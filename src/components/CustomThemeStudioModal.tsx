import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import {
  Palette,
  X,
  Check,
  AlertTriangle,
  Sparkles,
  Download,
  Upload,
  RotateCcw,
  Shield,
  Wand2,
  Building2,
  Lock,
  Box,
  Play,
  Volume2,
  VolumeX,
  Globe,
  Heart,
  Trash2,
  Copy,
  Search,
  Eye,
  Rocket,
  KeyRound,
} from 'lucide-react';
import { useTheme, ThemeStudioTab, isReducedMotionActive } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useNetwork } from '../context/NetworkContext';
import { apiFetch } from '../lib/api';
import { triggerCelebration3D } from './Celebration3D';
import { UserAvatar3D, CodeforcesNameplate } from './UserAvatar3D';
import type { EquippedCosmetics } from '../types/cosmetics';

gsap.registerPlugin(useGSAP);

type StudioModalTab = ThemeStudioTab | 'sharing';

interface SharedThemeItem {
  id: string;
  shareCode: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl?: string | null;
  authorEquippedCosmetics?: EquippedCosmetics;
  title: string;
  description: string;
  customTheme: CustomThemeConfig;
  celebration3d?: Celebration3DConfig | null;
  likesCount: number;
  appliesCount: number;
  likedByMe: boolean;
  createdAt: string;
}
import {
  CustomThemeConfig,
  CustomThemeBaseMode,
  CustomThemeRadiusPreset,
  CustomThemeFontPreset,
  CustomThemeBgPattern,
  CustomThemeCardStyle,
  CustomThemeButtonStyle,
  ThemeMode,
  Celebration3DConfig,
  CelebrationEffect,
  CelebrationIntensity,
  CelebrationSpeed,
  CelebrationIcon,
  Ui3DLevel,
  CURATED_THEME_PRESETS,
  DEFAULT_CUSTOM_THEME,
  DEFAULT_CELEBRATION_3D,
  DEFAULT_UI_3D_LEVEL,
  getContrastRatio,
  getReadableOnColor,
  autoFixContrast,
  isValidHex,
  sanitizeCustomTheme,
  sanitizeThemeName,
  sanitizeCelebrationLabel,
  computeCustomThemeCssVars,
} from '../types/customTheme';

interface ColorFieldProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}

const ColorField: React.FC<ColorFieldProps> = ({ label, value, onChange }) => {
  const [textVal, setTextVal] = useState(value);

  useEffect(() => {
    setTextVal(value);
  }, [value]);

  const handleTextChange = (raw: string) => {
    setTextVal(raw);
    const trimmed = raw.trim();
    const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
    if (isValidHex(withHash)) {
      onChange(withHash.toLowerCase());
    }
  };

  return (
    <div className="theme-color-field">
      <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-main)' }}>{label}</span>
      <div className="theme-color-inputs">
        <input
          type="color"
          className="theme-color-picker"
          aria-label={label}
          value={isValidHex(value) ? value : '#4f46e5'}
          onChange={(e) => onChange(e.target.value.toLowerCase())}
        />
        <input
          type="text"
          className="input-field theme-hex-input"
          aria-label={`${label} Hex`}
          value={textVal}
          maxLength={7}
          onChange={(e) => handleTextChange(e.target.value)}
          onBlur={() => setTextVal(value)}
        />
      </div>
    </div>
  );
};

const EFFECT_OPTIONS: ReadonlyArray<{ id: CelebrationEffect; label: string; desc: string }> = [
  { id: 'medal3d', label: 'Huy Chương 3D', desc: 'Xoay 3D + vòng quỹ đạo' },
  { id: 'holoCard3d', label: 'Thẻ Hologram', desc: 'Thẻ nổi ánh cầu vồng' },
  { id: 'cubeBurst3d', label: 'Tinh Thể 3D', desc: 'Vỡ khối lập phương Z-depth' },
  { id: 'warpPortal3d', label: 'Cổng Không Gian', desc: 'Vòng ánh sáng lao tới' },
  { id: 'supernova3d', label: 'Siêu Tân Tinh 3D', desc: 'Hút trọng lực → nổ cầu vồng 3D' },
  { id: 'cyberStrike3d', label: 'Thiên Lôi Cyber 3D', desc: 'Cột laser thiên không + sét lục giác' },
  { id: 'none', label: 'Tắt', desc: 'Yên tĩnh hoàn toàn' },
];

const ICON_OPTIONS: ReadonlyArray<{ id: CelebrationIcon; label: string }> = [
  { id: 'trophy', label: '🏆 Cúp' },
  { id: 'star', label: '⭐ Sao' },
  { id: 'crown', label: '👑 Vương miện' },
  { id: 'flame', label: '🔥 Lửa' },
  { id: 'code', label: '💻 Code' },
  { id: 'bolt', label: '⚡ Sét' },
];

export const CustomThemeStudioModal: React.FC = () => {
  const { role, user } = useAuth();
  const { serverUrl } = useNetwork();
  const isHost = role === 'host';

  const {
    isThemeStudioOpen,
    themeStudioTab,
    closeThemeStudio,
    customTheme,
    schoolThemeConfig,
    isCustomThemeAllowed,
    celebration3d,
    ui3dLevel,
    setPreviewCustomTheme,
    savePersonalTheme,
    saveCelebration3D,
    resetPersonalTheme,
    saveSchoolTheme,
  } = useTheme();

  const [activeTab, setActiveTab] = useState<StudioModalTab>('personal');
  const [draft, setDraft] = useState<CustomThemeConfig>(customTheme);
  const [draft3d, setDraft3d] = useState<Celebration3DConfig>(celebration3d);
  const [draftUi3dLevel, setDraftUi3dLevel] = useState<Ui3DLevel>(ui3dLevel);

  // Community Theme Sharing Hub State
  const [sharedThemes, setSharedThemes] = useState<SharedThemeItem[]>([]);
  const [sharingLoading, setSharingLoading] = useState(false);
  const [allowThemeSharing, setAllowThemeSharing] = useState(true);
  const [shareSearch, setShareSearch] = useState('');
  const [shareSort, setShareSort] = useState<'popular' | 'newest'>('popular');
  const [publishTitle, setPublishTitle] = useState('');
  const [publishDesc, setPublishDesc] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [lastPublishedCode, setLastPublishedCode] = useState<string | null>(null);
  const [copiedShareCode, setCopiedShareCode] = useState<string | null>(null);
  const [importCode, setImportCode] = useState('');
  const [importingCode, setImportingCode] = useState(false);
  const [previewingShared, setPreviewingShared] = useState<SharedThemeItem | null>(null);

  const modalScopeRef = useRef<HTMLDivElement | null>(null);
  const galleryScopeRef = useRef<HTMLDivElement | null>(null);

  // Admin policy draft state
  const [adminAllowStudent, setAdminAllowStudent] = useState<boolean>(schoolThemeConfig.allowStudentCustomTheme);
  const [adminDefaultTheme, setAdminDefaultTheme] = useState<ThemeMode>(schoolThemeConfig.schoolDefaultTheme);
  const [adminSchoolCustom, setAdminSchoolCustom] = useState<CustomThemeConfig>(
    schoolThemeConfig.schoolCustomTheme || customTheme || DEFAULT_CUSTOM_THEME
  );
  const [adminSchool3d, setAdminSchool3d] = useState<Celebration3DConfig>(
    schoolThemeConfig.schoolCelebration3d || celebration3d || DEFAULT_CELEBRATION_3D
  );
  const [adminSchoolUi3d, setAdminSchoolUi3d] = useState<Ui3DLevel>(
    schoolThemeConfig.schoolUi3dLevel || DEFAULT_UI_3D_LEVEL
  );

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);

  // Reset drafts cleanly only on modal open (false -> true) so saving School Theme preserves its success banner
  useEffect(() => {
    if (!isThemeStudioOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      if (themeStudioTab === 'admin' && isHost) {
        setActiveTab('admin');
      } else if (themeStudioTab === 'effects3d') {
        setActiveTab('effects3d');
      } else {
        setActiveTab('personal');
      }
      setDraft(customTheme || DEFAULT_CUSTOM_THEME);
      setDraft3d(celebration3d || DEFAULT_CELEBRATION_3D);
      setDraftUi3dLevel(ui3dLevel || DEFAULT_UI_3D_LEVEL);
      setAdminAllowStudent(schoolThemeConfig.allowStudentCustomTheme);
      setAdminDefaultTheme(schoolThemeConfig.schoolDefaultTheme);
      setAdminSchoolCustom(schoolThemeConfig.schoolCustomTheme || customTheme || DEFAULT_CUSTOM_THEME);
      setAdminSchool3d(schoolThemeConfig.schoolCelebration3d || celebration3d || DEFAULT_CELEBRATION_3D);
      setAdminSchoolUi3d(schoolThemeConfig.schoolUi3dLevel || DEFAULT_UI_3D_LEVEL);
      setPublishTitle(customTheme?.name || '');
      setPublishDesc('');
      setLastPublishedCode(null);
      setPreviewingShared(null);
      setStatusMsg(null);
    }
  }, [isThemeStudioOpen, themeStudioTab, isHost, customTheme, celebration3d, ui3dLevel, schoolThemeConfig]);

  const fetchSharedThemes = useCallback(async () => {
    if (!serverUrl) return;
    setSharingLoading(true);
    try {
      const qs = new URLSearchParams({ sort: shareSort });
      if (shareSearch.trim()) qs.set('search', shareSearch.trim());
      const res = await apiFetch(`${serverUrl}/api/themes/shared?${qs.toString()}`, {
        headers: { 'X-Bypass-Cache': '1' },
      });
      if (res.ok) {
        const json = await res.json();
        setSharedThemes(Array.isArray(json.themes) ? json.themes : []);
        if (typeof json.allowThemeSharing === 'boolean') {
          setAllowThemeSharing(json.allowThemeSharing);
        }
      }
    } catch (err) {
      console.error('Failed to load shared themes:', err);
    } finally {
      setSharingLoading(false);
    }
  }, [serverUrl, shareSearch, shareSort]);

  useEffect(() => {
    if (!isThemeStudioOpen || activeTab !== 'sharing') return;
    const timer = window.setTimeout(() => {
      void fetchSharedThemes();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [isThemeStudioOpen, activeTab, fetchSharedThemes]);

  // GSAP modal enter (0.98 -> 1, transform + autoAlpha only)
  useGSAP(
    () => {
      if (!isThemeStudioOpen || !modalScopeRef.current) return;
      const skip =
        isReducedMotionActive() ||
        document.documentElement.getAttribute('data-ui-3d') === 'off' ||
        document.documentElement.getAttribute('data-exam-focus') === 'true';
      if (skip) return;
      gsap.fromTo(
        '.theme-studio-modal',
        { autoAlpha: 0, scale: 0.98, y: 12 },
        { autoAlpha: 1, scale: 1, y: 0, duration: 0.3, ease: 'power2.out', clearProps: 'transform,opacity,visibility' }
      );
    },
    { scope: modalScopeRef, dependencies: [isThemeStudioOpen], revertOnUpdate: true }
  );

  // GSAP staggered gallery reveal on Community Sharing tab
  useGSAP(
    () => {
      if (!isThemeStudioOpen || activeTab !== 'sharing' || !galleryScopeRef.current || sharedThemes.length === 0) return;
      const skip =
        isReducedMotionActive() ||
        document.documentElement.getAttribute('data-ui-3d') === 'off' ||
        document.documentElement.getAttribute('data-exam-focus') === 'true';
      if (skip) return;
      gsap.fromTo(
        '.theme-sharing-card',
        { autoAlpha: 0, y: 12, scale: 0.98 },
        {
          autoAlpha: 1,
          y: 0,
          scale: 1,
          duration: 0.28,
          stagger: 0.045,
          ease: 'power2.out',
          clearProps: 'transform,opacity,visibility',
        }
      );
    },
    { scope: galleryScopeRef, dependencies: [isThemeStudioOpen, activeTab, sharedThemes.length], revertOnUpdate: true }
  );

  // Instant live preview on workspace behind modal while editing colors or previewing community theme
  useEffect(() => {
    if (!isThemeStudioOpen) return;
    if (activeTab === 'personal') {
      if (isCustomThemeAllowed || isHost) {
        setPreviewCustomTheme(draft);
      } else {
        setPreviewCustomTheme(null);
      }
    } else if (activeTab === 'sharing') {
      setPreviewCustomTheme(previewingShared?.customTheme || null);
    } else if (activeTab === 'admin' && adminDefaultTheme === 'custom') {
      setPreviewCustomTheme(adminSchoolCustom);
    } else {
      setPreviewCustomTheme(null);
    }
  }, [
    isThemeStudioOpen,
    activeTab,
    draft,
    previewingShared,
    adminDefaultTheme,
    adminSchoolCustom,
    isCustomThemeAllowed,
    isHost,
    setPreviewCustomTheme,
  ]);

  // Escape closes & reverts preview cleanly
  useEffect(() => {
    if (!isThemeStudioOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeThemeStudio();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isThemeStudioOpen, closeThemeStudio]);

  const ratioOnApp = useMemo(() => getContrastRatio(draft.textMain, draft.bgApp), [draft.textMain, draft.bgApp]);
  const ratioOnSurface = useMemo(() => getContrastRatio(draft.textMain, draft.bgSurface), [draft.textMain, draft.bgSurface]);
  const minContrast = Math.min(ratioOnApp, ratioOnSurface);
  const contrastPass = minContrast >= 4.5;

  const previewTarget = activeTab === 'admin' ? adminSchoolCustom : draft;
  const previewVars = useMemo(() => computeCustomThemeCssVars(previewTarget), [previewTarget]);
  const previewBtnText = useMemo(() => getReadableOnColor(previewTarget.primary), [previewTarget.primary]);

  if (!isThemeStudioOpen) return null;

  const updateDraft = (patch: Partial<CustomThemeConfig>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    setStatusMsg(null);
  };

  const updateDraft3d = (patch: Partial<Celebration3DConfig>) => {
    setDraft3d((prev) => ({ ...prev, ...patch }));
    setStatusMsg(null);
  };

  const applyPreset = (preset: CustomThemeConfig) => {
    if (activeTab === 'admin') {
      setAdminSchoolCustom({ ...preset });
      setAdminDefaultTheme('custom');
    } else {
      setDraft({ ...preset });
    }
    setStatusMsg({ type: 'info', text: `Đã nạp bộ màu mẫu "${preset.name}" — xem trước trực tiếp.` });
  };

  const handleAutoFixContrast = () => {
    const fixed = autoFixContrast(draft);
    setDraft(fixed);
    const fixedMin = Math.min(
      getContrastRatio(fixed.textMain, fixed.bgApp),
      getContrastRatio(fixed.textMain, fixed.bgSurface)
    );
    setStatusMsg({
      type: 'success',
      text: `Đã tự động cân chỉnh màu chữ đạt chuẩn WCAG AA (${fixedMin.toFixed(1)}:1).`,
    });
  };

  const handlePreview3D = (cfg: Celebration3DConfig) => {
    if (cfg.effect === 'none') {
      setStatusMsg({ type: 'info', text: 'Hiệu ứng đang ở chế độ Tắt — chọn 1 hiệu ứng 3D để xem thử.' });
      return;
    }
    triggerCelebration3D({
      title: 'Tổng A + B (SUM_AB)',
      subtitle: 'Xem trước Hiệu ứng 3D',
      score: 100,
      maxScore: 100,
      timeMs: 14,
      memoryMb: 3.2,
      isOfficialExam: false,
      overrideConfig: {
        ...cfg,
        label: sanitizeCelebrationLabel(cfg.label, 'ACCEPTED!'),
      },
    });
  };

  const handleExportJson = () => {
    const payload = activeTab === 'admin' ? adminSchoolCustom : draft;
    const slug =
      sanitizeThemeName(payload.name, 'custom-theme')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'custom-theme';
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.theme.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatusMsg({ type: 'success', text: `Đã xuất file ${slug}.theme.json.` });
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 64 * 1024) {
      setStatusMsg({ type: 'error', text: 'File JSON quá lớn (tối đa 64KB).' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        const clean = sanitizeCustomTheme(parsed);
        if (!clean) {
          setStatusMsg({ type: 'error', text: 'File JSON không đúng định dạng màu #RRGGBB hợp lệ.' });
          return;
        }
        if (activeTab === 'admin') {
          setAdminSchoolCustom(clean);
          setAdminDefaultTheme('custom');
        } else {
          setDraft(clean);
        }
        setStatusMsg({ type: 'success', text: `Đã nhập giao diện "${clean.name}" thành công!` });
      } catch {
        setStatusMsg({ type: 'error', text: 'Không thể đọc file JSON giao diện.' });
      }
    };
    reader.readAsText(file);
  };

  const handleSavePersonal = async () => {
    setSaving(true);
    setStatusMsg(null);
    const cleanDraft: CustomThemeConfig = {
      ...draft,
      name: sanitizeThemeName(draft.name, 'Theme Cá Nhân'),
    };
    const res = await savePersonalTheme('custom', cleanDraft, draft3d, draftUi3dLevel);
    setSaving(false);
    if (res.ok) {
      closeThemeStudio();
    } else {
      setStatusMsg({ type: 'error', text: res.error || 'Không thể lưu giao diện cá nhân.' });
    }
  };

  const handleSave3D = async () => {
    setSaving(true);
    setStatusMsg(null);
    const clean3d: Celebration3DConfig = {
      ...draft3d,
      label: sanitizeCelebrationLabel(draft3d.label, 'ACCEPTED!'),
    };
    const res = await saveCelebration3D(clean3d, draftUi3dLevel);
    setSaving(false);
    if (res.ok) {
      setStatusMsg({ type: 'success', text: 'Đã lưu cấu hình Hiệu ứng 3D & Mức độ UI 3D thành công!' });
    } else {
      setStatusMsg({ type: 'error', text: res.error || 'Không thể lưu cấu hình 3D.' });
    }
  };

  const handleResetPersonal = async () => {
    setSaving(true);
    setStatusMsg(null);
    const res = await resetPersonalTheme();
    setSaving(false);
    if (res.ok) {
      setDraft(DEFAULT_CUSTOM_THEME);
      setDraft3d(DEFAULT_CELEBRATION_3D);
      setDraftUi3dLevel(DEFAULT_UI_3D_LEVEL);
      setStatusMsg({ type: 'success', text: 'Đã đặt lại giao diện cá nhân về mặc định.' });
    } else {
      setStatusMsg({ type: 'error', text: res.error || 'Không thể đặt lại giao diện.' });
    }
  };

  const handleSaveSchool = async () => {
    setSaving(true);
    setStatusMsg(null);
    const cleanSchoolCustom: CustomThemeConfig = {
      ...adminSchoolCustom,
      name: sanitizeThemeName(adminSchoolCustom.name, 'Theme Toàn Trường'),
    };
    const cleanSchool3d: Celebration3DConfig = {
      ...adminSchool3d,
      label: sanitizeCelebrationLabel(adminSchool3d.label, 'ACCEPTED!'),
    };
    const res = await saveSchoolTheme({
      schoolDefaultTheme: adminDefaultTheme,
      schoolCustomTheme: cleanSchoolCustom,
      allowStudentCustomTheme: adminAllowStudent,
      schoolCelebration3d: cleanSchool3d,
      schoolUi3dLevel: adminSchoolUi3d,
    });
    setSaving(false);
    if (res.ok) {
      setStatusMsg({
        type: 'success',
        text: 'Đã lưu & phát sóng Theme + Hiệu ứng 3D Toàn Trường tới toàn bộ máy trạm!',
      });
    } else {
      setStatusMsg({ type: 'error', text: res.error || 'Không thể lưu Theme Toàn Trường.' });
    }
  };

  const handleUseSchoolTheme = () => {
    if (!schoolThemeConfig.schoolCustomTheme) return;
    setDraft({ ...schoolThemeConfig.schoolCustomTheme });
    setStatusMsg({ type: 'info', text: 'Đã nạp Theme Trường vào trình chỉnh sửa cá nhân.' });
  };

  const handleCopyCode = (code: string) => {
    if (!code) return;
    void navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedShareCode(code);
    window.setTimeout(() => setCopiedShareCode((cur) => (cur === code ? null : cur)), 2000);
  };

  const handlePublishSharedTheme = async () => {
    const cleanTitle = publishTitle.trim() || sanitizeThemeName(draft.name, 'Theme Cá Nhân');
    if (cleanTitle.length < 2) {
      setStatusMsg({ type: 'error', text: 'Tiêu đề giao diện cần tối thiểu 2 ký tự.' });
      return;
    }
    setPublishing(true);
    setStatusMsg(null);
    try {
      const res = await apiFetch(`${serverUrl}/api/themes/shared`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: cleanTitle,
          description: publishDesc.trim(),
          customTheme: { ...draft, name: cleanTitle },
          celebration3d: draft3d,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusMsg({ type: 'error', text: json.error || 'Không thể đăng chia sẻ giao diện.' });
        return;
      }
      const created: SharedThemeItem | undefined = json.theme;
      if (created) {
        setLastPublishedCode(created.shareCode);
        setSharedThemes((prev) => [created, ...prev.filter((t) => t.id !== created.id)]);
        setPublishDesc('');
        setStatusMsg({
          type: 'success',
          text: `Đã đăng "${created.title}" thành công! Mã chia sẻ: ${created.shareCode}`,
        });
      }
    } catch {
      setStatusMsg({ type: 'error', text: 'Lỗi kết nối khi đăng chia sẻ giao diện.' });
    } finally {
      setPublishing(false);
    }
  };

  const handleImportByShareCode = async () => {
    const clean = importCode.trim().toUpperCase();
    if (!clean) {
      setStatusMsg({ type: 'error', text: 'Vui lòng nhập mã chia sẻ (ví dụ: SJ-AB12CD).' });
      return;
    }
    setImportingCode(true);
    setStatusMsg(null);
    try {
      const res = await apiFetch(`${serverUrl}/api/themes/shared/code/${encodeURIComponent(clean)}`, {
        headers: { 'X-Bypass-Cache': '1' },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.theme) {
        setStatusMsg({ type: 'error', text: json.error || `Không tìm thấy giao diện mã "${clean}".` });
        return;
      }
      const found: SharedThemeItem = json.theme;
      setPreviewingShared(found);
      setSharedThemes((prev) => (prev.some((t) => t.id === found.id) ? prev : [found, ...prev]));
      setStatusMsg({
        type: 'success',
        text: `Đang xem thử "${found.title}" (${found.shareCode}) của ${found.authorName}!`,
      });
    } catch {
      setStatusMsg({ type: 'error', text: 'Lỗi kết nối khi tra cứu mã chia sẻ.' });
    } finally {
      setImportingCode(false);
    }
  };

  const handleToggleLikeShared = async (item: SharedThemeItem) => {
    try {
      const res = await apiFetch(`${serverUrl}/api/themes/shared/${encodeURIComponent(item.id)}/like`, {
        method: 'POST',
      });
      if (!res.ok) return;
      const json = await res.json();
      setSharedThemes((prev) =>
        prev.map((t) =>
          t.id === item.id
            ? { ...t, likedByMe: Boolean(json.liked), likesCount: Number(json.likesCount) || 0 }
            : t
        )
      );
    } catch {
      // ignore transient errors
    }
  };

  const handleApplySharedTheme = async (item: SharedThemeItem) => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const applyRes = await apiFetch(`${serverUrl}/api/themes/shared/${encodeURIComponent(item.id)}/apply`, {
        method: 'POST',
      });
      const applyJson = await applyRes.json().catch(() => ({}));
      const nextTheme = applyJson?.theme?.customTheme || item.customTheme;
      const next3d = applyJson?.theme?.celebration3d || item.celebration3d || draft3d;
      if (applyJson?.theme) {
        setSharedThemes((prev) =>
          prev.map((t) => (t.id === item.id ? { ...t, appliesCount: applyJson.theme.appliesCount } : t))
        );
      }
      setDraft(nextTheme);
      if (next3d) setDraft3d(next3d);
      const saveRes = await savePersonalTheme('custom', nextTheme, next3d, draftUi3dLevel);
      if (saveRes.ok) {
        setPreviewingShared(null);
        setStatusMsg({ type: 'success', text: `Đã áp dụng giao diện "${item.title}" thành công!` });
      } else {
        setStatusMsg({ type: 'error', text: saveRes.error || 'Không thể lưu giao diện.' });
      }
    } catch {
      setStatusMsg({ type: 'error', text: 'Lỗi khi áp dụng giao diện cộng đồng.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSharedTheme = async (item: SharedThemeItem) => {
    try {
      const res = await apiFetch(`${serverUrl}/api/themes/shared/${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusMsg({ type: 'error', text: json.error || 'Không thể xóa giao diện này.' });
        return;
      }
      setSharedThemes((prev) => prev.filter((t) => t.id !== item.id));
      if (previewingShared?.id === item.id) setPreviewingShared(null);
      setStatusMsg({ type: 'info', text: `Đã xóa giao diện "${item.title}".` });
    } catch {
      setStatusMsg({ type: 'error', text: 'Lỗi kết nối khi xóa giao diện.' });
    }
  };

  return (
    <div
      ref={modalScopeRef}
      className="theme-studio-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Custom Theme Studio"
      onClick={closeThemeStudio}
    >
      <div className="theme-studio-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="theme-studio-header">
          <div className="theme-studio-title-wrap">
            <div className="theme-studio-title-icon">
              <Palette size={18} />
            </div>
            <div>
              <div style={{ fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-main)' }}>
                Custom Theme & 3D Studio
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                Tùy chỉnh màu sắc, kiểu thẻ & hiệu ứng 3D 60fps (100% Offline)
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'nowrap', flexShrink: 0 }}>
            <div className="theme-studio-tabs" role="tablist" style={{ flexWrap: 'nowrap', whiteSpace: 'nowrap' }}>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'personal'}
                className={`theme-studio-tab-btn ${activeTab === 'personal' ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab('personal');
                  setStatusMsg(null);
                }}
              >
                <Sparkles size={13} />
                <span>Giao diện</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'effects3d'}
                className={`theme-studio-tab-btn theme-sharing-btn ${activeTab === 'effects3d' ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab('effects3d');
                  setStatusMsg(null);
                }}
              >
                <Box size={13} />
                <span>Hiệu ứng 3D</span>
              </button>
              <button
                type="button"
                role="tab"
                data-testid="tab-theme-sharing"
                aria-selected={activeTab === 'sharing'}
                className={`theme-studio-tab-btn theme-sharing-btn ${activeTab === 'sharing' ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab('sharing');
                  setStatusMsg(null);
                }}
              >
                <Globe size={13} />
                <span>Chia Sẻ & Cộng Đồng</span>
              </button>
              {isHost && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'admin'}
                  className={`theme-studio-tab-btn ${activeTab === 'admin' ? 'active' : ''}`}
                  onClick={() => {
                    setActiveTab('admin');
                    setStatusMsg(null);
                  }}
                >
                  <Shield size={13} />
                  <span>Admin</span>
                </button>
              )}
            </div>

            <button
              type="button"
              className="btn btn-outline btn-xs"
              onClick={closeThemeStudio}
              aria-label="Đóng Custom Theme Studio"
              style={{ padding: '6px' }}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="theme-studio-body">
          {statusMsg && (
            <div className={`theme-studio-banner ${statusMsg.type}`}>
              {statusMsg.type === 'error' ? <AlertTriangle size={15} /> : <Check size={15} />}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {activeTab === 'personal' && (
            <>
              {!isCustomThemeAllowed && (
                <div className="theme-studio-banner warning">
                  <Lock size={15} />
                  <span>
                    Giáo viên đang tạm khóa Custom Theme cho học sinh. Bạn vẫn có thể chọn Tối / Sáng / Pastel Bento.
                  </span>
                </div>
              )}

              {/* Presets + Name */}
              <div className="theme-studio-section">
                <div className="theme-studio-section-head">
                  <span className="theme-studio-section-title">1. Bộ màu mẫu chọn lọc</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {schoolThemeConfig.schoolCustomTheme && (
                      <button
                        type="button"
                        className="btn btn-outline btn-xs"
                        onClick={handleUseSchoolTheme}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.73rem' }}
                      >
                        <Building2 size={13} /> Dùng Theme Trường
                      </button>
                    )}
                    <input
                      type="text"
                      className="input-field"
                      value={draft.name}
                      maxLength={48}
                      onChange={(e) => updateDraft({ name: e.target.value })}
                      placeholder="Tên giao diện..."
                      aria-label="Tên giao diện"
                      style={{ width: '175px', padding: '5px 9px', fontSize: '0.78rem', fontWeight: 600 }}
                    />
                  </div>
                </div>

                <div className="theme-preset-grid">
                  {CURATED_THEME_PRESETS.map((preset) => {
                    const isSelected =
                      draft.primary === preset.primary &&
                      draft.bgApp === preset.bgApp &&
                      draft.bgSurface === preset.bgSurface;
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        className={`theme-preset-chip ${isSelected ? 'active' : ''}`}
                        onClick={() => applyPreset(preset)}
                      >
                        <span className="theme-preset-swatches">
                          <span className="theme-preset-dot" style={{ background: preset.bgApp }} />
                          <span className="theme-preset-dot" style={{ background: preset.primary }} />
                          <span className="theme-preset-dot" style={{ background: preset.textMain }} />
                        </span>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {preset.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Color Pickers + Live WCAG AA Contrast Meter */}
              <div className="theme-studio-section">
                <div className="theme-studio-section-head">
                  <span className="theme-studio-section-title">2. Bảng màu & Độ tương phản WCAG AA</span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    Chuẩn dễ đọc ≥ 4.5:1 trên nền & thẻ
                  </span>
                </div>

                <div className="theme-color-grid">
                  <ColorField label="Màu chủ đạo (Primary)" value={draft.primary} onChange={(primary) => updateDraft({ primary })} />
                  <ColorField label="Nền ứng dụng (Canvas)" value={draft.bgApp} onChange={(bgApp) => updateDraft({ bgApp })} />
                  <ColorField label="Nền thẻ / Bề mặt" value={draft.bgSurface} onChange={(bgSurface) => updateDraft({ bgSurface })} />
                  <ColorField label="Màu chữ chính" value={draft.textMain} onChange={(textMain) => updateDraft({ textMain })} />
                </div>

                {draft.baseMode === 'cozy' && (
                  <div className="theme-color-grid" style={{ marginTop: '4px' }}>
                    <ColorField label="Bento Strawberry" value={draft.bentoStrawberry || '#fce0e8'} onChange={(bentoStrawberry) => updateDraft({ bentoStrawberry })} />
                    <ColorField label="Bento Matcha" value={draft.bentoMatcha || '#def5e8'} onChange={(bentoMatcha) => updateDraft({ bentoMatcha })} />
                    <ColorField label="Bento Butter" value={draft.bentoButter || '#fef2cc'} onChange={(bentoButter) => updateDraft({ bentoButter })} />
                    <ColorField label="Bento Taro" value={draft.bentoTaro || '#ece0fb'} onChange={(bentoTaro) => updateDraft({ bentoTaro })} />
                  </div>
                )}

                <div className={`theme-contrast-bar ${contrastPass ? 'pass' : 'fail'}`}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {contrastPass ? <Check size={15} /> : <AlertTriangle size={15} />}
                    <span>
                      {contrastPass
                        ? `WCAG AA ${minContrast.toFixed(1)}:1 ✓ (Nền ${ratioOnApp.toFixed(1)}:1 • Thẻ ${ratioOnSurface.toFixed(1)}:1)`
                        : `Tương phản thấp ${minContrast.toFixed(1)}:1 (< 4.5:1 — khó đọc!)`}
                    </span>
                  </div>
                  {!contrastPass && (
                    <button
                      type="button"
                      className="btn btn-primary btn-xs"
                      onClick={handleAutoFixContrast}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.73rem' }}
                    >
                      <Wand2 size={13} /> Tự cân chỉnh tương phản
                    </button>
                  )}
                </div>
              </div>

              {/* Style Selectors */}
              <div className="theme-studio-section">
                <span className="theme-studio-section-title">3. Hình khối, Phông chữ & Hiệu ứng bề mặt</span>
                <div className="theme-option-grid">
                  <div className="theme-option-group">
                    <span className="theme-option-label">Nền tảng (Base)</span>
                    <div className="theme-segmented">
                      {(
                        [
                          { id: 'dark', label: 'Tối' },
                          { id: 'light', label: 'Sáng' },
                          { id: 'cozy', label: 'Cozy' },
                        ] as { id: CustomThemeBaseMode; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`theme-segmented-btn ${draft.baseMode === opt.id ? 'active' : ''}`}
                          onClick={() => updateDraft({ baseMode: opt.id })}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="theme-option-group">
                    <span className="theme-option-label">Bo góc</span>
                    <div className="theme-segmented">
                      {(
                        [
                          { id: 'sharp', label: 'Gọn' },
                          { id: 'modern', label: 'Hiện đại' },
                          { id: 'bento', label: 'Bo tròn' },
                        ] as { id: CustomThemeRadiusPreset; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`theme-segmented-btn ${draft.radiusPreset === opt.id ? 'active' : ''}`}
                          onClick={() => updateDraft({ radiusPreset: opt.id })}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="theme-option-group">
                    <span className="theme-option-label">Phông chữ (100% Offline)</span>
                    <div className="theme-segmented">
                      {(
                        [
                          { id: 'inter', label: 'Inter' },
                          { id: 'cozy', label: 'Quicksand' },
                          { id: 'mono', label: 'Mono' },
                        ] as { id: CustomThemeFontPreset; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`theme-segmented-btn ${draft.fontPreset === opt.id ? 'active' : ''}`}
                          onClick={() => updateDraft({ fontPreset: opt.id })}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="theme-option-group">
                    <span className="theme-option-label">Họa tiết nền</span>
                    <div className="theme-segmented">
                      {(
                        [
                          { id: 'solid', label: 'Trơn' },
                          { id: 'dots', label: 'Chấm bi' },
                          { id: 'grid', label: 'Lưới' },
                        ] as { id: CustomThemeBgPattern; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`theme-segmented-btn ${draft.bgPattern === opt.id ? 'active' : ''}`}
                          onClick={() => updateDraft({ bgPattern: opt.id })}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="theme-option-group">
                    <span className="theme-option-label">Kiểu thẻ</span>
                    <div className="theme-segmented">
                      {(
                        [
                          { id: 'flat', label: 'Phẳng' },
                          { id: 'glass', label: 'Kính mờ' },
                          { id: 'sticker', label: 'Sticker' },
                        ] as { id: CustomThemeCardStyle; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`theme-segmented-btn ${draft.cardStyle === opt.id ? 'active' : ''}`}
                          onClick={() => updateDraft({ cardStyle: opt.id })}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="theme-option-group">
                    <span className="theme-option-label">Kiểu nút bấm</span>
                    <div className="theme-segmented">
                      {(
                        [
                          { id: 'flat', label: 'Phẳng' },
                          { id: 'clay', label: '3D Clay' },
                        ] as { id: CustomThemeButtonStyle; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`theme-segmented-btn ${draft.buttonStyle === opt.id ? 'active' : ''}`}
                          onClick={() => updateDraft({ buttonStyle: opt.id })}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {activeTab === 'effects3d' && (
            <>
              <div className="theme-studio-section">
                <div className="theme-studio-section-head">
                  <span className="theme-studio-section-title">1. Hiệu ứng Ăn mừng 3D khi AC / Mở khóa Chặng</span>
                  <button
                    type="button"
                    className="btn btn-primary btn-xs"
                    onClick={() => handlePreview3D(draft3d)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 700 }}
                  >
                    <Play size={13} fill="currentColor" /> Chạy thử 3D ngay
                  </button>
                </div>

                <div className="theme-preset-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                  {EFFECT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`theme-preset-chip ${draft3d.effect === opt.id ? 'active' : ''}`}
                      onClick={() => updateDraft3d({ effect: opt.id })}
                      style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '2px' }}
                    >
                      <span style={{ fontWeight: 800, fontSize: '0.8rem' }}>{opt.label}</span>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 500 }}>{opt.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="theme-studio-section">
                <span className="theme-studio-section-title">2. Tùy biến Màu sắc, Cường độ, Nhãn & Âm thanh</span>
                <div className="theme-option-grid">
                  <div className="theme-option-group">
                    <span className="theme-option-label">Màu hiệu ứng</span>
                    <div className="theme-segmented">
                      <button
                        type="button"
                        className={`theme-segmented-btn ${draft3d.colorMode === 'auto' ? 'active' : ''}`}
                        onClick={() => updateDraft3d({ colorMode: 'auto' })}
                      >
                        Tự động theo Theme
                      </button>
                      <button
                        type="button"
                        className={`theme-segmented-btn ${draft3d.colorMode === 'custom' ? 'active' : ''}`}
                        onClick={() => updateDraft3d({ colorMode: 'custom' })}
                      >
                        Tự chọn màu
                      </button>
                    </div>
                  </div>

                  <div className="theme-option-group">
                    <span className="theme-option-label">Mức độ hiệu ứng 3D giao diện</span>
                    <div className="theme-segmented">
                      {(
                        [
                          { id: 'off', label: 'Tắt' },
                          { id: 'subtle', label: 'Nhẹ' },
                          { id: 'full', label: 'Đầy đủ' },
                        ] as { id: Ui3DLevel; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`theme-segmented-btn ${draftUi3dLevel === opt.id ? 'active' : ''}`}
                          onClick={() => setDraftUi3dLevel(opt.id)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="theme-option-group">
                    <span className="theme-option-label">Cường độ hạt 3D</span>
                    <div className="theme-segmented">
                      {(
                        [
                          { id: 'light', label: 'Nhẹ' },
                          { id: 'medium', label: 'Vừa' },
                          { id: 'burst', label: 'Bùng nổ' },
                        ] as { id: CelebrationIntensity; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`theme-segmented-btn ${draft3d.intensity === opt.id ? 'active' : ''}`}
                          onClick={() => updateDraft3d({ intensity: opt.id })}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="theme-option-group">
                    <span className="theme-option-label">Tốc độ hoạt ảnh</span>
                    <div className="theme-segmented">
                      {(
                        [
                          { id: 'fast', label: 'Nhanh' },
                          { id: 'normal', label: 'Chuẩn' },
                          { id: 'cinematic', label: 'Điện ảnh' },
                        ] as { id: CelebrationSpeed; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`theme-segmented-btn ${draft3d.speed === opt.id ? 'active' : ''}`}
                          onClick={() => updateDraft3d({ speed: opt.id })}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {draft3d.colorMode === 'custom' && (
                  <div className="theme-color-grid">
                    <ColorField
                      label="Màu chính 3D"
                      value={draft3d.primaryColor}
                      onChange={(primaryColor) => updateDraft3d({ primaryColor })}
                    />
                    <ColorField
                      label="Màu phát sáng (Glow)"
                      value={draft3d.glowColor}
                      onChange={(glowColor) => updateDraft3d({ glowColor })}
                    />
                  </div>
                )}

                <div className="theme-option-grid">
                  <div className="theme-option-group">
                    <span className="theme-option-label">Nhãn ngắn nổi bật (1–16 ký tự)</span>
                    <input
                      type="text"
                      className="input-field"
                      value={draft3d.label}
                      maxLength={16}
                      onChange={(e) => updateDraft3d({ label: e.target.value })}
                      placeholder="ACCEPTED!"
                      aria-label="Nhãn ngắn 3D"
                      style={{ padding: '7px 10px', fontSize: '0.82rem', fontWeight: 700 }}
                    />
                  </div>

                  <div className="theme-option-group">
                    <span className="theme-option-label">Âm thanh chúc mừng (Web Audio 2-nốt)</span>
                    <button
                      type="button"
                      className={`btn btn-sm ${draft3d.soundEnabled ? 'btn-primary' : 'btn-outline'}`}
                      onClick={() => updateDraft3d({ soundEnabled: !draft3d.soundEnabled })}
                      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                    >
                      {draft3d.soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                      {draft3d.soundEnabled ? 'Đang bật (tự tắt khi thi thật)' : 'Đang tắt tiếng'}
                    </button>
                  </div>
                </div>

                <div className="theme-option-group">
                  <span className="theme-option-label">Biểu tượng dập nổi 3D</span>
                  <div className="theme-preset-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                    {ICON_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`theme-preset-chip ${draft3d.icon === opt.id ? 'active' : ''}`}
                        onClick={() => updateDraft3d({ icon: opt.id })}
                        style={{ justifyContent: 'center' }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {activeTab === 'admin' && isHost && (
            <>
              <div className="theme-studio-section">
                <span className="theme-studio-section-title">Chính sách Custom Theme cho Học sinh</span>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-color)',
                    cursor: 'pointer',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-main)' }}>
                      Cho phép Học sinh dùng Custom Theme
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      Khi tắt, học sinh sẽ tự động dùng Theme Mặc Định Toàn Trường (không xóa bản lưu cũ).
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={adminAllowStudent}
                    onChange={(e) => setAdminAllowStudent(e.target.checked)}
                    style={{ width: '18px', height: '18px', accentColor: 'var(--primary)', cursor: 'pointer' }}
                  />
                </label>
              </div>

              <div className="theme-studio-section">
                <span className="theme-studio-section-title">Theme & Hiệu ứng 3D Mặc Định Toàn Trường</span>
                <div className="theme-segmented">
                  {(
                    [
                      { id: 'dark', label: 'Tối' },
                      { id: 'light', label: 'Sáng' },
                      { id: 'cozy', label: 'Pastel Bento' },
                      { id: 'custom', label: 'Custom Trường' },
                    ] as { id: ThemeMode; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`theme-segmented-btn ${adminDefaultTheme === opt.id ? 'active' : ''}`}
                      onClick={() => setAdminDefaultTheme(opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="theme-option-grid" style={{ marginTop: '4px' }}>
                  <div className="theme-option-group">
                    <span className="theme-option-label">Hiệu ứng AC 3D mặc định</span>
                    <select
                      className="input-field"
                      value={adminSchool3d.effect}
                      onChange={(e) => setAdminSchool3d((prev) => ({ ...prev, effect: e.target.value as CelebrationEffect }))}
                      style={{ padding: '6px 10px', fontSize: '0.8rem', fontWeight: 600 }}
                    >
                      {EFFECT_OPTIONS.map((o) => (
                        <option key={o.id} value={o.id}>{o.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="theme-option-group">
                    <span className="theme-option-label">Mức độ UI 3D toàn trường</span>
                    <div className="theme-segmented">
                      {(
                        [
                          { id: 'off', label: 'Tắt' },
                          { id: 'subtle', label: 'Nhẹ' },
                          { id: 'full', label: 'Đầy đủ' },
                        ] as { id: Ui3DLevel; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`theme-segmented-btn ${adminSchoolUi3d === opt.id ? 'active' : ''}`}
                          onClick={() => setAdminSchoolUi3d(opt.id)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    flexWrap: 'wrap',
                    marginTop: '4px',
                  }}
                >
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                    Custom Trường: <strong>{adminSchoolCustom.name}</strong> ({adminSchoolCustom.primary})
                  </span>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-xs"
                      onClick={() => handlePreview3D(adminSchool3d)}
                      style={{ fontSize: '0.73rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      <Play size={12} /> Thử 3D Trường
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-xs"
                      onClick={() => {
                        setAdminSchoolCustom({ ...draft });
                        setAdminSchool3d({ ...draft3d });
                        setAdminSchoolUi3d(draftUi3dLevel);
                        setAdminDefaultTheme('custom');
                        setStatusMsg({
                          type: 'info',
                          text: `Đã sao chép "${draft.name}" & Hiệu ứng 3D sang cấu hình Toàn Trường.`,
                        });
                      }}
                      style={{ fontSize: '0.73rem' }}
                    >
                      Lấy từ tab Cá nhân
                    </button>
                  </div>
                </div>

                <div className="theme-preset-grid" style={{ marginTop: '4px' }}>
                  {CURATED_THEME_PRESETS.map((preset) => (
                    <button
                      key={`admin-${preset.name}`}
                      type="button"
                      className={`theme-preset-chip ${
                        adminSchoolCustom.primary === preset.primary &&
                        adminSchoolCustom.bgApp === preset.bgApp
                          ? 'active'
                          : ''
                      }`}
                      onClick={() => applyPreset(preset)}
                    >
                      <span className="theme-preset-swatches">
                        <span className="theme-preset-dot" style={{ background: preset.bgApp }} />
                        <span className="theme-preset-dot" style={{ background: preset.primary }} />
                        <span className="theme-preset-dot" style={{ background: preset.textMain }} />
                      </span>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {preset.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {activeTab === 'sharing' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Live preview notice when previewing a community theme */}
              {previewingShared && (
                <div
                  data-testid="sharing-live-preview-banner"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    flexWrap: 'wrap',
                    padding: '10px 14px',
                    borderRadius: '14px',
                    background: 'rgba(56, 189, 248, 0.14)',
                    border: '1.5px solid rgba(56, 189, 248, 0.48)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-main)' }}>
                    <Eye size={15} style={{ color: 'var(--accent-cyan)' }} />
                    <span>
                      Đang xem thử trực tiếp: <strong>{previewingShared.title}</strong>{' '}
                      <span style={{ fontFamily: 'var(--font-mono)', opacity: 0.85 }}>({previewingShared.shareCode})</span>
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-xs theme-sharing-btn"
                      onClick={() => setPreviewingShared(null)}
                    >
                      Hủy xem thử
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-xs theme-sharing-btn"
                      disabled={saving}
                      onClick={() => void handleApplySharedTheme(previewingShared)}
                    >
                      <Check size={13} /> Áp dụng ngay
                    </button>
                  </div>
                </div>
              )}

              {/* Row 1: Publish Own Theme + Import by Share Code */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
                {/* Publish Panel */}
                <div
                  style={{
                    padding: '14px 16px',
                    borderRadius: '16px',
                    background: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-color)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <div style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Rocket size={15} style={{ color: 'var(--primary)' }} />
                      Đăng & Chia Sẻ Theme Của Bạn
                    </div>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      {[draft.bgApp, draft.bgSurface, draft.primary, draft.textMain].map((hex, i) => (
                        <span
                          key={i}
                          style={{
                            width: 14,
                            height: 14,
                            borderRadius: '50%',
                            background: hex,
                            border: '1.5px solid var(--border-medium)',
                          }}
                        />
                      ))}
                    </div>
                  </div>

                  {!allowThemeSharing && !isHost ? (
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 10px', borderRadius: '10px', background: 'var(--bg-app)' }}>
                      <Lock size={14} /> Giáo viên đang tạm khóa tính năng đăng theme cộng đồng.
                    </div>
                  ) : (
                    <>
                      <input
                        type="text"
                        data-testid="share-theme-title-input"
                        className="input-field"
                        placeholder="Tên giao diện (2–60 ký tự, VD: Matcha Cozy Studio)"
                        maxLength={60}
                        value={publishTitle}
                        onChange={(e) => setPublishTitle(e.target.value)}
                        style={{ fontSize: '0.82rem', padding: '7px 11px' }}
                      />
                      <input
                        type="text"
                        data-testid="share-theme-desc-input"
                        className="input-field"
                        placeholder="Mô tả ngắn (tối đa 160 ký tự, tùy chọn)..."
                        maxLength={160}
                        value={publishDesc}
                        onChange={(e) => setPublishDesc(e.target.value)}
                        style={{ fontSize: '0.8rem', padding: '7px 11px' }}
                      />
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          data-testid="btn-publish-shared-theme"
                          className="btn btn-primary btn-sm theme-sharing-btn"
                          disabled={publishing}
                          onClick={() => void handlePublishSharedTheme()}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
                        >
                          <Rocket size={14} /> {publishing ? 'Đang đăng...' : 'Đăng & Tạo Mã Chia Sẻ'}
                        </button>

                        {lastPublishedCode && (
                          <button
                            type="button"
                            data-testid="published-share-code"
                            className="btn btn-outline btn-xs theme-sharing-btn"
                            onClick={() => handleCopyCode(lastPublishedCode)}
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontWeight: 800,
                              fontSize: '0.8rem',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              borderColor: 'var(--accent-emerald)',
                              color: 'var(--accent-emerald)',
                            }}
                            title="Bấm để sao chép mã chia sẻ"
                          >
                            {copiedShareCode === lastPublishedCode ? <Check size={13} /> : <Copy size={13} />}
                            {lastPublishedCode}
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>

                {/* Import by Share Code Panel */}
                <div
                  style={{
                    padding: '14px 16px',
                    borderRadius: '16px',
                    background: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-color)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <KeyRound size={15} style={{ color: 'var(--accent-cyan)' }} />
                      Nhập Mã Chia Sẻ (SJ-XXXXXX)
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                      Nhập mã do bạn bè hoặc giáo viên chia sẻ để xem thử trực tiếp ngay trên màn hình.
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="text"
                      data-testid="import-share-code-input"
                      className="input-field"
                      placeholder="VD: SJ-9K2M4X"
                      maxLength={12}
                      value={importCode}
                      onChange={(e) => setImportCode(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleImportByShareCode();
                        }
                      }}
                      style={{ flex: 1, fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '0.84rem', padding: '7px 11px' }}
                    />
                    <button
                      type="button"
                      data-testid="btn-import-share-code"
                      className="btn btn-secondary btn-sm theme-sharing-btn"
                      disabled={importingCode}
                      onClick={() => void handleImportByShareCode()}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap', fontWeight: 700 }}
                    >
                      <Eye size={14} /> {importingCode ? 'Đang tìm...' : 'Nhập & Xem Thử'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Community Theme Gallery Header */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '7px' }}>
                  <Globe size={16} style={{ color: 'var(--primary)' }} />
                  Thư Viện Theme Cộng Đồng ({sharedThemes.length})
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ position: 'relative' }}>
                    <Search size={13} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    <input
                      type="text"
                      data-testid="community-theme-search"
                      className="input-field"
                      placeholder="Tìm tên, tác giả, mã SJ-..."
                      value={shareSearch}
                      onChange={(e) => setShareSearch(e.target.value)}
                      style={{ paddingLeft: '30px', fontSize: '0.78rem', width: '210px', height: '32px' }}
                    />
                  </div>
                  <div style={{ display: 'inline-flex', borderRadius: '10px', overflow: 'hidden', border: '1px solid var(--border-color)' }}>
                    <button
                      type="button"
                      data-testid="sort-shared-popular"
                      onClick={() => setShareSort('popular')}
                      className="theme-sharing-btn"
                      style={{
                        padding: '5px 11px',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        border: 'none',
                        cursor: 'pointer',
                        background: shareSort === 'popular' ? 'var(--primary)' : 'var(--bg-surface-elevated)',
                        color: shareSort === 'popular' ? '#ffffff' : 'var(--text-secondary)',
                      }}
                    >
                      Phổ biến
                    </button>
                    <button
                      type="button"
                      data-testid="sort-shared-newest"
                      onClick={() => setShareSort('newest')}
                      className="theme-sharing-btn"
                      style={{
                        padding: '5px 11px',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        border: 'none',
                        cursor: 'pointer',
                        background: shareSort === 'newest' ? 'var(--primary)' : 'var(--bg-surface-elevated)',
                        color: shareSort === 'newest' ? '#ffffff' : 'var(--text-secondary)',
                      }}
                    >
                      Mới nhất
                    </button>
                  </div>
                </div>
              </div>

              {/* Community Gallery Grid */}
              <div ref={galleryScopeRef}>
                {sharingLoading ? (
                  <div style={{ textAlign: 'center', padding: '28px', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                    Đang tải thư viện giao diện cộng đồng...
                  </div>
                ) : sharedThemes.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '32px 16px', borderRadius: '16px', background: 'var(--bg-surface-elevated)', border: '1px dashed var(--border-medium)', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                    Chưa có giao diện nào phù hợp. Hãy là người đầu tiên chia sẻ bộ màu độc đáo của bạn!
                  </div>
                ) : (
                  <div
                    data-testid="community-themes-grid"
                    style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(265px, 1fr))', gap: '12px' }}
                  >
                    {sharedThemes.map((item) => {
                      const canDelete = isHost || (user?.id && String(user.id) === String(item.authorId));
                      const isPreviewActive = previewingShared?.id === item.id;
                      const th = item.customTheme;
                      return (
                        <div
                          key={item.id}
                          data-testid={`shared-theme-card-${item.shareCode}`}
                          className="theme-sharing-card"
                          style={{
                            borderColor: isPreviewActive ? 'var(--accent-cyan)' : undefined,
                            boxShadow: isPreviewActive ? '0 0 0 2px rgba(56, 189, 248, 0.35)' : undefined,
                          }}
                        >
                          {/* Mini Color-Swatch Header Bar */}
                          <div
                            style={{
                              height: '46px',
                              borderRadius: '10px',
                              padding: '8px 10px',
                              background: th.bgApp,
                              border: `1.5px solid ${th.primary}`,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '8px',
                            }}
                          >
                            <div
                              style={{
                                padding: '3px 9px',
                                borderRadius: '8px',
                                background: th.bgSurface,
                                color: th.textMain,
                                fontSize: '0.73rem',
                                fontWeight: 800,
                                maxWidth: '150px',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {item.title}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <span style={{ width: 12, height: 12, borderRadius: '50%', background: th.primary, border: '1px solid rgba(255,255,255,0.6)' }} />
                              <span style={{ width: 12, height: 12, borderRadius: '50%', background: th.bgSurface, border: '1px solid rgba(255,255,255,0.6)' }} />
                              <span style={{ width: 12, height: 12, borderRadius: '50%', background: th.textMain, border: '1px solid rgba(255,255,255,0.6)' }} />
                            </div>
                          </div>

                          {/* Author + Share Code */}
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                              <UserAvatar3D
                                size="xs"
                                avatarUrl={item.authorAvatarUrl}
                                frameId={item.authorEquippedCosmetics?.avatar_frame}
                                name={item.authorName}
                                serverUrl={serverUrl}
                              />
                              <div style={{ minWidth: 0 }}>
                                <CodeforcesNameplate
                                  name={item.authorName}
                                  nameplateId={item.authorEquippedCosmetics?.nameplate}
                                  style={{ fontSize: '0.78rem', maxWidth: '130px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                                />
                                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                                  {item.appliesCount} lượt dùng
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              className="btn btn-outline btn-xs theme-sharing-btn"
                              onClick={() => handleCopyCode(item.shareCode)}
                              style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', padding: '2px 7px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                              title="Sao chép mã chia sẻ"
                            >
                              {copiedShareCode === item.shareCode ? <Check size={11} /> : <Copy size={11} />}
                              {item.shareCode}
                            </button>
                          </div>

                          {item.description && (
                            <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', lineHeight: 1.4, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                              {item.description}
                            </div>
                          )}

                          {/* Actions */}
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginTop: 'auto', paddingTop: '4px' }}>
                            <div style={{ display: 'flex', gap: '6px' }}>
                              <button
                                type="button"
                                className="btn btn-outline btn-xs theme-sharing-btn"
                                onClick={() => setPreviewingShared(isPreviewActive ? null : item)}
                                style={{ fontSize: '0.72rem', padding: '4px 8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                              >
                                <Eye size={12} /> {isPreviewActive ? 'Đang xem' : 'Xem thử'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-primary btn-xs theme-sharing-btn"
                                disabled={saving}
                                onClick={() => void handleApplySharedTheme(item)}
                                style={{ fontSize: '0.72rem', padding: '4px 9px', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 700 }}
                              >
                                <Check size={12} /> Áp dụng
                              </button>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <button
                                type="button"
                                className="btn btn-outline btn-xs theme-sharing-btn"
                                onClick={() => void handleToggleLikeShared(item)}
                                style={{
                                  fontSize: '0.72rem',
                                  padding: '4px 7px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  color: item.likedByMe ? '#f43f5e' : 'var(--text-secondary)',
                                  borderColor: item.likedByMe ? 'rgba(244, 63, 94, 0.5)' : undefined,
                                }}
                                aria-label="Thích giao diện"
                              >
                                <Heart size={12} fill={item.likedByMe ? '#f43f5e' : 'none'} />
                                {item.likesCount}
                              </button>
                              {canDelete && (
                                <button
                                  type="button"
                                  className="btn btn-outline btn-xs theme-sharing-btn"
                                  onClick={() => void handleDeleteSharedTheme(item)}
                                  style={{ padding: '4px 6px', color: 'var(--accent-rose)' }}
                                  title="Xóa giao diện đã chia sẻ"
                                  aria-label="Xóa giao diện"
                                >
                                  <Trash2 size={12} />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Live Mini Preview Box (shown on Personal & Admin tabs) */}
          {activeTab !== 'effects3d' && activeTab !== 'sharing' && (
            <div
              className="theme-mini-preview"
              style={{
                backgroundColor: previewTarget.bgApp,
                backgroundImage:
                  previewTarget.bgPattern === 'dots'
                    ? `radial-gradient(${previewVars['--custom-pattern-dot']} 1.25px, transparent 1.25px)`
                    : previewTarget.bgPattern === 'grid'
                      ? `linear-gradient(to right, ${previewVars['--custom-pattern-grid']} 1px, transparent 1px), linear-gradient(to bottom, ${previewVars['--custom-pattern-grid']} 1px, transparent 1px)`
                      : 'none',
                backgroundSize: previewTarget.bgPattern === 'grid' ? '20px 20px' : '16px 16px',
                fontFamily: previewVars['--font-sans'],
              }}
            >
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: previewVars['--radius-lg'],
                  background: previewTarget.bgSurface,
                  color: previewTarget.textMain,
                  border:
                    previewTarget.cardStyle === 'sticker'
                      ? '3px solid rgba(255,255,255,0.92)'
                      : `1px solid ${previewVars['--border-medium']}`,
                  boxShadow:
                    previewTarget.cardStyle === 'flat'
                      ? '0 1px 3px rgba(0,0,0,0.06)'
                      : '0 8px 20px -6px rgba(0,0,0,0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: previewVars['--text-secondary'], textTransform: 'uppercase' }}>
                    Xem trước trực tiếp • {previewTarget.name}
                  </div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 800, color: previewTarget.textMain, marginTop: '2px' }}>
                    Kỳ thi Tin học Trẻ — AC 100/100 điểm
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span
                    style={{
                      padding: '4px 10px',
                      borderRadius: '9999px',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      background: previewVars['--status-ac-bg'],
                      color: previewVars['--status-ac-text'],
                      border: `1px solid ${previewVars['--status-ac-border']}`,
                    }}
                  >
                    AC • 12ms
                  </span>
                  <span
                    style={{
                      padding: '6px 14px',
                      borderRadius: previewTarget.buttonStyle === 'clay' ? '9999px' : previewVars['--radius-md'],
                      background: previewTarget.primary,
                      color: previewBtnText,
                      fontSize: '0.76rem',
                      fontWeight: 800,
                      borderBottom: previewTarget.buttonStyle === 'clay' ? '3px solid rgba(24,18,14,0.25)' : 'none',
                    }}
                  >
                    Nộp Bài
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="theme-studio-footer">
          <div className="theme-studio-footer-group">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportFile}
              style={{ display: 'none' }}
            />
            {activeTab !== 'effects3d' && activeTab !== 'sharing' && (
              <>
                <button
                  type="button"
                  className="btn btn-outline btn-xs theme-sharing-btn"
                  onClick={() => fileInputRef.current?.click()}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                >
                  <Upload size={13} /> Import JSON
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-xs theme-sharing-btn"
                  onClick={handleExportJson}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                >
                  <Download size={13} /> Export JSON
                </button>
              </>
            )}
            {activeTab !== 'admin' && activeTab !== 'sharing' && (
              <button
                type="button"
                className="btn btn-outline btn-xs theme-sharing-btn"
                onClick={handleResetPersonal}
                disabled={saving}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                <RotateCcw size={13} /> Đặt lại
              </button>
            )}
          </div>

          <div className="theme-studio-footer-group">
            <button
              type="button"
              className="btn btn-outline btn-sm theme-sharing-btn"
              onClick={closeThemeStudio}
              disabled={saving}
            >
              Đóng
            </button>
            {activeTab === 'personal' ? (
              <button
                type="button"
                className="btn btn-primary btn-sm theme-sharing-btn"
                onClick={handleSavePersonal}
                disabled={saving || !isCustomThemeAllowed}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
              >
                <Check size={14} /> {saving ? 'Đang lưu...' : 'Lưu & Áp dụng'}
              </button>
            ) : activeTab === 'effects3d' ? (
              <button
                type="button"
                className="btn btn-primary btn-sm theme-sharing-btn"
                onClick={handleSave3D}
                disabled={saving}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
              >
                <Check size={14} /> {saving ? 'Đang lưu...' : 'Lưu Hiệu ứng 3D'}
              </button>
            ) : activeTab === 'sharing' ? (
              <button
                type="button"
                className="btn btn-primary btn-sm theme-sharing-btn"
                onClick={() => setActiveTab('personal')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
              >
                <Palette size={14} /> Chỉnh sửa Theme Cá Nhân
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-sm theme-sharing-btn"
                onClick={handleSaveSchool}
                disabled={saving}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
              >
                <Shield size={14} /> {saving ? 'Đang phát sóng...' : 'Lưu & Áp dụng làm Theme Toàn Trường'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CustomThemeStudioModal;
