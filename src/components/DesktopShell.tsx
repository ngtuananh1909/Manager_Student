import React, { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme, isReducedMotionActive } from '../context/ThemeContext';
import { DEFAULT_FREE_ITEM_IDS, EquippedCosmetics, getCosmeticPalette, normalizeEquippedCosmetics } from '../types/cosmetics';
import { useNetwork } from '../context/NetworkContext';
import { StatusBar } from './StatusBar';
import { StudentBroadcaster } from './StudentBroadcaster';
import { ThemeSwitcher } from './ThemeSwitcher';
import { CustomThemeStudioModal } from './CustomThemeStudioModal';
import { Celebration3D } from './Celebration3D';
import { GlobalEventBanner3D } from './GlobalEventBanner3D';
import { UserAvatar3D, CodeforcesNameplate } from './UserAvatar3D';
import { AvatarPickerModal } from './AvatarPickerModal';
import { UpdateLogsModal } from './UpdateLogsModal';
import { FullscreenTakeoverCanvas } from './VfxStudio/FullscreenTakeoverCanvas';
import { ViewportVfxLayer } from './VfxStudio/ViewportVfxLayer';
import { VfxStudioModal, type VfxCosmeticCategory } from './VfxStudio/VfxStudioModal';
import { VFX_OPEN_STUDIO_EVENT, loadVfxSettings } from './VfxStudio/vfxConfig';
import '../styles/ide-studio.css';
import { prefetchTab } from '../lib/prefetcher';
import { downloadDesktopApp } from '../lib/api';
import {
  Code2,
  Crown,
  History,
  Trophy,
  BarChart3,
  Layers,
  Sparkles,
  Users,
  Activity,
  ShieldAlert,
  School,
  Settings,
  LogOut,
  LineChart,
  ChevronRight,
  Compass,
  FlaskConical,
  Swords,
  GraduationCap,
  Download,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  Search,
  CornerDownLeft,
  X,
  ZapOff,
  Palette,
  Terminal,
  HelpCircle,
  Keyboard,
  Menu,
  SlidersHorizontal
} from 'lucide-react';
import { apiFetch, isElectron } from '../lib/api';
import { useEscapeClose } from '../hooks/useEscapeClose';

interface Props {
  activeTab?: string;
  setActiveTab?: (tab: string) => void;
  children: React.ReactNode;
}

interface NavItem {
  id: string;
  path: string;
  label: string;
  icon: React.ReactNode;
  shortcut?: string;
  featured?: boolean;
  badge?: string;
}

interface NavSection {
  id: string;
  label: string;
  items: NavItem[];
}

interface UserCosmeticsFields {
  equippedCosmetics?: unknown;
  avatarUrl?: string | null;
}

const SIDEBAR_STORAGE_KEY = 'schooljudge_sidebar_expanded';
const COMPACT_VIEWPORT_BREAKPOINT = 1280;

export const DesktopShell: React.FC<Props> = ({ activeTab, setActiveTab, children }) => {
  const { role, user, logout } = useAuth();
  const { theme, setTheme, openThemeStudio, isCustomThemeAllowed, ui3dLevel, cycleUi3dLevel, reducedMotion, toggleReducedMotion } = useTheme();
  const { serverUrl } = useNetwork();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showHeaderUtils, setShowHeaderUtils] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const headerUtilsRef = useRef<HTMLDivElement | null>(null);
  const [isAvatarPickerOpen, setIsAvatarPickerOpen] = useState(false);
  const [isVfxStudioOpen, setIsVfxStudioOpen] = useState(false);
  const [vfxOwnedIds, setVfxOwnedIds] = useState<string[]>([...DEFAULT_FREE_ITEM_IDS]);
  const [localEquippedOverride, setLocalEquippedOverride] = useState<EquippedCosmetics | null>(null);

  const userCosmetics = user as (typeof user & UserCosmeticsFields) | null;
  const equipped = useMemo(
    () => normalizeEquippedCosmetics(localEquippedOverride ?? userCosmetics?.equippedCosmetics),
    [localEquippedOverride, userCosmetics?.equippedCosmetics]
  );

  useEffect(() => {
    setLocalEquippedOverride(null);
    setVfxOwnedIds([...DEFAULT_FREE_ITEM_IDS]);
  }, [user?.id]);

  useEffect(() => {
    const onOpenAvatar = () => setIsAvatarPickerOpen(true);
    const onOpenVfxStudio = () => setIsVfxStudioOpen(true);
    const onProfileCosmeticsUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (detail?.equipped && (!detail?.userId || !user?.id || detail.userId === user.id)) {
        setLocalEquippedOverride(normalizeEquippedCosmetics(detail.equipped));
      }
    };
    window.addEventListener('schooljudge-open-avatar-picker', onOpenAvatar);
    window.addEventListener(VFX_OPEN_STUDIO_EVENT, onOpenVfxStudio);
    window.addEventListener('schooljudge:profile-cosmetics-updated', onProfileCosmeticsUpdated);
  return () => {
      window.removeEventListener('schooljudge-open-avatar-picker', onOpenAvatar);
      window.removeEventListener(VFX_OPEN_STUDIO_EVENT, onOpenVfxStudio);
      window.removeEventListener('schooljudge:profile-cosmetics-updated', onProfileCosmeticsUpdated);
    };
  }, [user?.id]);

  useEffect(() => {
    if (!isVfxStudioOpen || !user?.id || !serverUrl) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch(`${serverUrl}/api/cosmetics/me`);
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (cancelled) return;
        const merged = Array.from(
          new Set([
            ...DEFAULT_FREE_ITEM_IDS,
            ...(Array.isArray(data?.ownedItemIds) ? data.ownedItemIds : []),
          ])
        );
        setVfxOwnedIds(merged);
        if (data?.equipped) {
          setLocalEquippedOverride(normalizeEquippedCosmetics(data.equipped));
        }
      } catch {
        // Fallback safely to DEFAULT_FREE_ITEM_IDS
      }
    })();
  return () => {
      cancelled = true;
    };
  }, [isVfxStudioOpen, user?.id, serverUrl]);

  const handleEquipVfxCosmetic = async (category: VfxCosmeticCategory, itemId: string | null) => {
    if (!user?.id || !serverUrl) return;
    try {
      const res = await apiFetch(`${serverUrl}/api/cosmetics/equip`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, itemId }),
      });
      if (!res.ok) return;
      const data = await res.json();
      const nextEquipped = normalizeEquippedCosmetics(data?.equipped || { ...equipped, [category]: itemId });
      setLocalEquippedOverride(nextEquipped);
      window.dispatchEvent(
        new CustomEvent('schooljudge:profile-cosmetics-updated', {
          detail: { userId: user.id, avatarUrl: data?.avatarUrl ?? userCosmetics?.avatarUrl, equipped: nextEquipped },
        })
      );
    } catch {
      // Non-fatal network error
    }
  };

  // Pure-DOM Rank/Palette-Colored Click Ripple (0 React re-renders, disabled in Exam Focus / 3D Off / Reduced Motion / VFX Click Burst)
  const equippedFramePalette = getCosmeticPalette(equipped.avatar_frame);
  useEffect(() => {
    const rippleColor = equippedFramePalette?.glow || equippedFramePalette?.primary || '';
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (loadVfxSettings().clickBurstEnabled) return;
      if (
        isReducedMotionActive() ||
        document.documentElement.getAttribute('data-ui-3d') === 'off' ||
        document.documentElement.getAttribute('data-exam-focus') === 'true'
      ) {
        return;
      }
      const existing = document.querySelectorAll('.ccj-click-ripple');
      if (existing.length >= 3) {
        existing[0]?.remove();
      }
      const ring = document.createElement('span');
      ring.className = 'ccj-click-ripple';
      ring.style.left = `${e.clientX}px`;
      ring.style.top = `${e.clientY}px`;
      if (rippleColor) {
        ring.style.setProperty('--ccj-ripple-color', rippleColor);
      }
      document.body.appendChild(ring);
      window.setTimeout(() => {
        ring.remove();
      }, 440);
    };
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
  return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [equippedFramePalette?.glow, equippedFramePalette?.primary]);
  const location = useLocation();
  const navigate = useNavigate();
  const currentPath = location.pathname;
  const navGroupRef = useRef<HTMLElement | null>(null);
  const navItemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [railIndicator, setRailIndicator] = useState<{ top: number; height: number; visible: boolean }>({
    top: 0,
    height: 36,
    visible: false,
  });
  const [isUpdateLogsOpen, setIsUpdateLogsOpen] = useState(false);

  // Persistent Sidebar Expanded State (auto-compacts on <=1280px unless explicitly pinned)
  const [isSidebarExpanded, setIsSidebarExpanded] = useState<boolean>(() => {
    const saved = localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (saved !== null) return saved === 'true';
    return typeof window !== 'undefined' ? window.innerWidth > COMPACT_VIEWPORT_BREAKPOINT : true;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleViewportResize = () => {
      if (localStorage.getItem(SIDEBAR_STORAGE_KEY) !== null) return;
      setIsSidebarExpanded(window.innerWidth > COMPACT_VIEWPORT_BREAKPOINT);
    };
    window.addEventListener('resize', handleViewportResize);
  return () => window.removeEventListener('resize', handleViewportResize);
  }, []);

  // Reactive Full-Viewport IDE Mode (synced with document.documentElement[data-ide-fullscreen="true"])
  const [isIdeFullscreen, setIsIdeFullscreen] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return document.documentElement.getAttribute('data-ide-fullscreen') === 'true';
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncIdeFullscreen = () => {
      const next = document.documentElement.getAttribute('data-ide-fullscreen') === 'true';
      setIsIdeFullscreen((prev) => {
        if (prev !== next) {
          window.requestAnimationFrame(() => {
            window.dispatchEvent(new Event('resize'));
          });
        }
        return next;
      });
      if (document.documentElement.getAttribute('data-exam-focus') === 'true') {
        setIsCmdOpen(false);
      }
    };
    syncIdeFullscreen();
    const observer = new MutationObserver(syncIdeFullscreen);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-ide-fullscreen', 'data-exam-focus']
    });
  return () => observer.disconnect();
  }, []);

  // Command Palette (Ctrl+K) State
  const [isCmdOpen, setIsCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [cmdSelectedIndex, setCmdSelectedIndex] = useState(0);
  const cmdInputRef = useRef<HTMLInputElement | null>(null);

  useEscapeClose(showUserMenu, () => setShowUserMenu(false));
  useEscapeClose(showHeaderUtils, () => setShowHeaderUtils(false));
  useEscapeClose(isMobileDrawerOpen, () => setIsMobileDrawerOpen(false));
  useEscapeClose(isShortcutsOpen, () => setIsShortcutsOpen(false));
  useEscapeClose(isCmdOpen, () => setIsCmdOpen(false));

  // Auto-close transient overlays, drawers, and dialogs on route change
  const prevPathRef = useRef(currentPath);
  useEffect(() => {
    if (prevPathRef.current !== currentPath) {
      prevPathRef.current = currentPath;
      setIsMobileDrawerOpen(false);
      setShowHeaderUtils(false);
      setShowUserMenu(false);
      setIsShortcutsOpen(false);
      setIsCmdOpen(false);
      setIsUpdateLogsOpen(false);
      setIsVfxStudioOpen(false);
      setIsAvatarPickerOpen(false);
    }
  }, [currentPath]);

  useEffect(() => {
    if (!showHeaderUtils) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (headerUtilsRef.current && !headerUtilsRef.current.contains(event.target as Node)) {
        setShowHeaderUtils(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showHeaderUtils]);

  useEffect(() => {
    if (!showUserMenu) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setShowUserMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
  return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showUserMenu]);

  const toggleSidebar = () => {
    setIsSidebarExpanded(prev => {
      const next = !prev;
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      setTimeout(() => window.dispatchEvent(new Event('resize')), 190);
      return next;
    });
  };

  // Student Navigation Sections
  const studentSections: NavSection[] = [
    {
      id: 'student-practice',
      label: 'Thi & Luyện tập',
      items: [
        { id: 'contests', path: '/contests', label: 'Kỳ Thi & Kiểm Tra', icon: <Trophy size={18} />, shortcut: '1' },
        { id: 'problems', path: '/problems', label: 'Kho Bài Tập & Luyện Tập', icon: <Code2 size={18} />, shortcut: '2' },
        { id: 'workspace', path: '/workspace', label: 'ChauCao IDE', icon: <Terminal size={18} />, shortcut: '3', featured: true, badge: 'C++' },
        { id: 'sandbox', path: '/sandbox', label: 'Tự Luyện & Test Ground', icon: <FlaskConical size={18} />, shortcut: '6' },
      ],
    },
    {
      id: 'student-growth',
      label: 'Lộ trình & Đấu trường',
      items: [
        { id: 'roadmap', path: '/roadmap', label: 'Lộ Trình Thuật Toán', icon: <Compass size={18} />, shortcut: '4' },
        { id: 'arena', path: '/arena', label: 'Đấu Trường 1v1', icon: <Swords size={18} />, shortcut: '5' },
      ],
    },
    {
      id: 'student-results',
      label: 'Thành tích & Kết quả',
      items: [
        { id: 'leaderboard', path: '/leaderboard', label: 'Bảng Xếp Hạng', icon: <BarChart3 size={18} />, shortcut: '7' },
        { id: 'submissions', path: '/submissions', label: 'Lịch Sử Nộp Bài', icon: <Layers size={18} />, shortcut: '8' },
        { id: 'badges', path: '/badges', label: 'Huy Hiệu & Thành Tích', icon: <Sparkles size={18} />, shortcut: '9' },
        { id: 'hall-of-fame', path: '/hall-of-fame', label: 'Hall of Fame', icon: <Crown size={18} /> },
        { id: 'transcript', path: '/transcript', label: 'Học Bạ & Báo Cáo Điểm', icon: <GraduationCap size={18} /> },
      ],
    },
  ];

  // Teacher Navigation Sections (4 logical groups)
  const teacherSections: NavSection[] = [
    {
      id: 'teacher-organize',
      label: 'Tổ chức thi',
      items: [
        { id: 'contests-manage', path: '/teacher/contests', label: 'Kỳ Thi & Ca Thi', icon: <Trophy size={18} />, shortcut: '1' },
        { id: 'classes', path: '/teacher/classes', label: 'Quản Lý Lớp Học', icon: <School size={18} />, shortcut: '8' },
        { id: 'students', path: '/teacher/students', label: 'Quản Lý Học Sinh', icon: <Users size={18} />, shortcut: '2' },
      ],
    },
    {
      id: 'teacher-content',
      label: 'Học liệu & Đề',
      items: [
        { id: 'problems-manage', path: '/teacher/problems', label: 'Ngân Hàng Đề & Test', icon: <Layers size={18} />, shortcut: '3' },
        { id: 'roadmap-manage', path: '/teacher/roadmap', label: 'Lộ Trình Học Tập', icon: <Compass size={18} />, shortcut: '4' },
        { id: 'achievements-manage', path: '/teacher/achievements', label: 'Danh Hiệu & Đổi Quà', icon: <Sparkles size={18} /> },
      ],
    },
    {
      id: 'teacher-monitor',
      label: 'Giám sát & Thống kê',
      items: [
        { id: 'live-monitor', path: '/teacher/live-monitor', label: 'Giám Sát Phòng Thi Live', icon: <Activity size={18} />, shortcut: '5' },
        { id: 'anti-cheat', path: '/teacher/anti-cheat', label: 'Cảnh Báo Gian Lận', icon: <ShieldAlert size={18} />, shortcut: '7' },
        { id: 'leaderboard', path: '/teacher/leaderboard', label: 'Bảng Xếp Hạng & Rating', icon: <BarChart3 size={18} />, shortcut: '6' },
        { id: 'statistics', path: '/teacher/statistics', label: 'Báo Cáo Thống Kê', icon: <LineChart size={18} />, shortcut: '9' },
        { id: 'teacher-hall-of-fame', path: '/teacher/hall-of-fame', label: 'Hall of Fame', icon: <Crown size={18} /> },
        { id: 'teacher-transcript', path: '/teacher/transcript', label: 'Học Bạ & Báo Cáo Điểm', icon: <GraduationCap size={18} /> },
      ],
    },
    {
      id: 'teacher-system',
      label: 'Hệ thống',
      items: [
        { id: 'settings', path: '/teacher/settings', label: 'Cấu Hình Máy Chấm', icon: <Settings size={18} />, shortcut: '0' },
      ],
    },
  ];

  const currentNavSections = role === 'host' ? teacherSections : studentSections;
  const currentNavItems = currentNavSections.flatMap((section) => section.items);

  // Determine active item using exact match or nested segment prefix
  const activeItem = currentNavItems.find(item => {
    if (currentPath === item.path) return true;
    if (item.path !== '/' && currentPath.startsWith(`${item.path}/`)) return true;
    if (activeTab && item.id === activeTab) return true;
    return false;
  });

  const activeTitle = activeItem
    ? activeItem.label
    : (currentPath.includes('/problem') || activeTab === 'problem-detail' ? 'Môi Trường Làm Bài Thi' : 'Không gian làm việc');

  // GPU-composited sliding active indicator for sidebar navigation
  useLayoutEffect(() => {
    const updateIndicator = () => {
      const id = activeItem?.id;
      const el = id ? navItemRefs.current[id] : null;
      if (!el) {
        setRailIndicator(prev => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      const nextTop = el.offsetTop;
      const nextHeight = el.offsetHeight || 36;
      setRailIndicator(prev =>
        prev.top === nextTop && prev.height === nextHeight && prev.visible
          ? prev
          : { top: nextTop, height: nextHeight, visible: true }
      );
    };
    updateIndicator();
    window.addEventListener('resize', updateIndicator);
    const timer = window.setTimeout(updateIndicator, 210);
  return () => {
      window.removeEventListener('resize', updateIndicator);
      window.clearTimeout(timer);
    };
  }, [activeItem?.id, isSidebarExpanded, role, theme]);

  const handleNavClick = (item: NavItem) => {
    setIsMobileDrawerOpen(false);
    if (setActiveTab) setActiveTab(item.id);
    navigate(item.path);
  };

  const handleBrandClick = () => {
    setIsMobileDrawerOpen(false);
    const defaultPath = role === 'host' ? '/teacher/contests' : '/contests';
    if (setActiveTab) setActiveTab(role === 'host' ? 'contests-manage' : 'contests');
    navigate(defaultPath);
  };

  // Command Palette Items
  const commandActions = [
    ...currentNavItems.map(item => ({
      id: `nav:${item.id}`,
      label: `Đi tới: ${item.label}`,
      category: role === 'host' ? 'Phân hệ Giáo Viên' : 'Phân hệ Học Sinh',
      icon: item.icon,
      action: () => {
        handleNavClick(item);
        setIsCmdOpen(false);
      }
    })),
    {
      id: 'act:theme-dark',
      label: `Giao diện: Chế độ Tối (Dark Mode)${theme === 'dark' ? ' • Đang dùng' : ''}`,
      category: 'Giao diện & Hệ thống',
      icon: <Moon size={16} />,
      action: () => {
        setTheme('dark');
        setIsCmdOpen(false);
      }
    },
    {
      id: 'act:theme-light',
      label: `Giao diện: Chế độ Sáng (Light Mode)${theme === 'light' ? ' • Đang dùng' : ''}`,
      category: 'Giao diện & Hệ thống',
      icon: <Sun size={16} />,
      action: () => {
        setTheme('light');
        setIsCmdOpen(false);
      }
    },
    {
      id: 'act:theme-cozy',
      label: `Giao diện: Cozy Pastel Bento & Sticker${theme === 'cozy' ? ' • Đang dùng' : ''}`,
      category: 'Giao diện & Hệ thống',
      icon: <Sparkles size={16} />,
      action: () => {
        setTheme('cozy');
        setIsCmdOpen(false);
      }
    },
    {
      id: 'act:theme-custom',
      label: `Chuyển sang Custom Theme${theme === 'custom' ? ' • Đang dùng' : !isCustomThemeAllowed ? ' (Đang bị khóa)' : ''}`,
      category: 'Giao diện & Hệ thống',
      icon: <Palette size={16} />,
      action: () => {
        if (isCustomThemeAllowed) {
          setTheme('custom');
        } else {
          openThemeStudio('personal');
        }
        setIsCmdOpen(false);
      }
    },
    {
      id: 'act:theme-studio',
      label: 'Mở Custom Theme Studio (Tùy chỉnh màu sắc, kiểu thẻ, font)',
      category: 'Giao diện & Hệ thống',
      icon: <Palette size={16} />,
      action: () => {
        setIsCmdOpen(false);
        openThemeStudio('personal');
      }
    },
    {
      id: 'act:avatar-picker',
      label: 'Đổi Avatar & Khung 3D Codeforces (Tải ảnh / 12 Preset Offline)',
      category: 'Giao diện & Hệ thống',
      icon: <Sparkles size={16} />,
      action: () => {
        setIsCmdOpen(false);
        setIsAvatarPickerOpen(true);
      }
    },
    {
      id: 'act:theme-studio-3d',
      label: 'Mở Custom Theme Studio: Hiệu ứng 3D & Ăn mừng AC',
      category: 'Giao diện & Hệ thống',
      icon: <Sparkles size={16} />,
      action: () => {
        setIsCmdOpen(false);
        openThemeStudio('effects3d');
      }
    },
    {
      id: 'act:ui-3d-cycle',
      label: `Giao diện: Đổi mức độ UI 3D (Hiện tại: ${ui3dLevel === 'full' ? 'Đầy đủ' : ui3dLevel === 'subtle' ? 'Nhẹ' : 'Tắt'})`,
      category: 'Giao diện & Hệ thống',
      icon: <Layers size={16} />,
      action: () => {
        cycleUi3dLevel();
        setIsCmdOpen(false);
      }
    },
    ...(role === 'host'
      ? [
          {
            id: 'act:theme-studio-admin',
            label: 'Mở Custom Theme Studio: Quản trị Toàn trường (Admin)',
            category: 'Phân hệ Giáo Viên',
            icon: <Palette size={16} />,
            action: () => {
              setIsCmdOpen(false);
              openThemeStudio('admin');
            }
          }
        ]
      : []),
    {
      id: 'act:reduced-motion',
      label: reducedMotion ? 'Giao diện: Tắt chế độ Giảm hiệu ứng (Bật hoạt ảnh 60fps)' : 'Giao diện: Bật chế độ Giảm hiệu ứng (Reduced Motion)',
      category: 'Giao diện & Hệ thống',
      icon: <ZapOff size={16} />,
      action: () => {
        toggleReducedMotion();
        setIsCmdOpen(false);
      }
    },
    {
      id: 'act:sidebar',
      label: isSidebarExpanded ? 'Thu gọn Thanh điều hướng bên trái' : 'Mở rộng Thanh điều hướng bên trái',
      category: 'Giao diện & Hệ thống',
      icon: isSidebarExpanded ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />,
      action: () => {
        toggleSidebar();
        setIsCmdOpen(false);
      }
    }
  ];

  const filteredCommands = commandActions.filter(item =>
    item.label.toLowerCase().includes(cmdQuery.toLowerCase().trim()) ||
    item.category.toLowerCase().includes(cmdQuery.toLowerCase().trim())
  );

  // Global Ctrl+K & Alt+1..9 shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isIdeFull =
        typeof document !== 'undefined' &&
        document.documentElement.getAttribute('data-ide-fullscreen') === 'true';
      const isExamFocus =
        typeof document !== 'undefined' &&
        document.documentElement.getAttribute('data-exam-focus') === 'true';

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (isExamFocus) return;
        e.preventDefault();
        setIsCmdOpen(prev => !prev);
        setCmdQuery('');
        setCmdSelectedIndex(0);
      } else if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const isEditable =
          !!target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable ||
            !!target.closest('.monaco-editor'));
        if (isEditable || isCmdOpen || isExamFocus) return;
        e.preventDefault();
        setIsShortcutsOpen(prev => !prev);
      } else if (e.altKey && !e.ctrlKey && !e.metaKey) {
        // Yield Alt+1..9 to the Full-Viewport IDE (Alt+1 Đọc Đề, Alt+2 Full IDE, Alt+3 Chia Đôi)
        if (isIdeFull) return;
        const matched = currentNavItems.find(n => n.shortcut === e.key);
        if (matched) {
          e.preventDefault();
          handleNavClick(matched);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
  return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCmdOpen, currentNavItems]);

  useEffect(() => {
    if (isCmdOpen) {
      setTimeout(() => cmdInputRef.current?.focus(), 40);
    }
  }, [isCmdOpen]);

  // Only IDE routes are allowed to activate full-viewport IDE mode (prevents KeepAlive leaks!)
  // Matches App.tsx isActiveContestExamRoute (/contests/:contestId and /contests/:contestId/problem/:problemId)
  const isIdeCapableRoute =
    currentPath === '/workspace' ||
    currentPath === '/problem-detail' ||
    /^\/contests\/[^/]+/.test(currentPath);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!isIdeCapableRoute && document.documentElement.getAttribute('data-ide-fullscreen') === 'true') {
      document.documentElement.removeAttribute('data-ide-fullscreen');
      setIsIdeFullscreen(false);
    }
  }, [isIdeCapableRoute]);

  const effectiveIdeFullscreen = isIdeFullscreen && isIdeCapableRoute;
  const [isDownloadingDesktop, setIsDownloadingDesktop] = useState(false);
  const [desktopDownloadNotice, setDesktopDownloadNotice] = useState<string | null>(null);

  const handleDownloadDesktopClick = async () => {
    if (isDownloadingDesktop) return;
    setIsDownloadingDesktop(true);
    setDesktopDownloadNotice(null);
    const res = await downloadDesktopApp(serverUrl);
    setIsDownloadingDesktop(false);
    if (!res.ok && res.message) {
      setDesktopDownloadNotice(res.message);
      window.setTimeout(() => setDesktopDownloadNotice(null), 6000);
    }
  };

  const showRailLabels = isSidebarExpanded || isMobileDrawerOpen;

  return (
    <div className={`desktop-layout-root ${effectiveIdeFullscreen ? 'ide-fullscreen-mode' : ''}`}>
      {isMobileDrawerOpen && (
        <div
          className="mobile-rail-backdrop"
          aria-hidden="true"
          onClick={() => setIsMobileDrawerOpen(false)}
        />
      )}

      {/* LEFT COLLAPSIBLE ACTIVITY RAIL */}
      <aside
        className={`activity-rail ${isSidebarExpanded ? 'expanded' : ''} ${isMobileDrawerOpen ? 'mobile-open' : ''}`}
        aria-label="Activity Rail"
      >
        <div className="rail-top">
          {/* Top App Brand with THPT Trí Đức Logo */}
          <div
            className="rail-brand-wrap"
            title="ChauCaoJudge LAN — Trường THPT Trí Đức"
            onClick={handleBrandClick}
            style={{ cursor: 'pointer' }}
          >
            <div className="rail-brand-icon">
              <img src="./logo.jpg" alt="THPT Trí Đức" className="brand-logo-img" />
            </div>
            {showRailLabels && (
              <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                <div style={{ fontWeight: 600, fontSize: '0.88rem', fontFamily: 'var(--font-display)', color: 'var(--ccj-on-surface, var(--text-main))', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  ChauCao<span style={{ color: 'var(--primary-light)' }}>Judge</span>
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  THPT Trí Đức • C++ LAN
                </div>
              </div>
            )}
          </div>

          <div className="rail-divider" />

          {/* Grouped Navigation Sections */}
          <nav ref={navGroupRef} className={`rail-nav-group ${railIndicator.visible ? 'has-sliding-indicator' : ''}`}>
            <div
              className="rail-active-indicator"
              aria-hidden="true"
              style={{
                transform: `translate3d(0, ${railIndicator.top}px, 0)`,
                height: `${railIndicator.height}px`,
                opacity: railIndicator.visible ? 1 : 0,
                boxShadow:
                  ui3dLevel !== 'off' && equippedFramePalette?.glow
                    ? `0 0 18px -2px ${equippedFramePalette.glow}`
                    : undefined,
              }}
            />
            {currentNavSections.map((section, sectionIdx) => (
              <div key={section.id} className="rail-nav-section">
                {showRailLabels ? (
                  <div className="rail-section-label">{section.label}</div>
                ) : (
                  sectionIdx > 0 && <div className="rail-section-divider" aria-hidden="true" />
                )}
                {section.items.map((item) => {
                  const isActive = activeItem?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      ref={(el) => { navItemRefs.current[item.id] = el; }}
                      type="button"
                      data-testid={item.featured ? 'nav-featured-workspace' : undefined}
                      className={`rail-item ccj-pressable ${item.featured ? 'rail-item-featured-workspace' : ''} ${isActive ? 'active' : ''}`}
                      onMouseEnter={() => prefetchTab(item.id, role, serverUrl)}
                      onFocus={() => prefetchTab(item.id, role, serverUrl)}
                      onClick={() => handleNavClick(item)}
                      title={`${item.label}${item.shortcut ? ` (Alt+${item.shortcut})` : ''}`}
                    >
                      <span style={{ display: 'inline-flex', flexShrink: 0 }}>{item.icon}</span>
                      {showRailLabels && <span className="rail-item-label">{item.label}</span>}
                      {showRailLabels && item.badge && (
                        <span className="rail-workspace-badge">{item.badge}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        {/* Bottom Controls & User Profile */}
        <div className="rail-bottom">
          {/* Collapse / Expand Sidebar Toggle */}
          <button
            type="button"
            onClick={toggleSidebar}
            className="rail-item rail-collapse-toggle"
            title={isSidebarExpanded ? 'Thu gọn thanh điều hướng' : 'Mở rộng thanh điều hướng'}
          >
            {isSidebarExpanded ? <PanelLeftClose size={17} style={{ flexShrink: 0 }} /> : <PanelLeftOpen size={17} style={{ flexShrink: 0 }} />}
            {showRailLabels && <span className="rail-item-label" style={{ fontSize: '0.78rem' }}>Thu gọn menu</span>}
          </button>

          <div className="rail-divider" />

          <div ref={userMenuRef} className="rail-user-container" style={{ width: '100%', position: 'relative' }}>
            <button
              type="button"
              className="rail-item"
              onClick={() => setShowUserMenu(!showUserMenu)}
              title={user ? `${user.fullName || user.username} (${role === 'host' ? 'Giáo Viên' : 'Học Sinh'})` : 'Tài khoản'}
              style={{ width: showRailLabels ? '100%' : '38px', justifyContent: showRailLabels ? 'flex-start' : 'center', padding: showRailLabels ? '0 8px' : 0 }}
            >
              <UserAvatar3D
                avatarUrl={userCosmetics?.avatarUrl ?? undefined}
                frameId={equipped.avatar_frame}
                name={user?.fullName || user?.username || 'U'}
                serverUrl={serverUrl}
                size="sm"
              />
              {showRailLabels && (
                <div style={{ flex: 1, minWidth: 0, textAlign: 'left', overflow: 'hidden' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    <CodeforcesNameplate
                      name={user?.fullName || user?.username || ''}
                      nameplateId={equipped.nameplate}
                    />
                  </div>
                  <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)' }}>
                    {role === 'host' ? 'Giáo Viên / Host' : 'Học Sinh'}
                  </div>
                </div>
              )}
            </button>

            {/* Quick User Dropdown */}
            {showUserMenu && (
              <div className="rail-user-menu glass-panel animate-fade-in">
                <div className="rail-user-header">
                  <div className="rail-user-fullname">
                    <CodeforcesNameplate
                      name={user?.fullName || user?.username || ''}
                      nameplateId={equipped.nameplate}
                    />
                  </div>
                  <div className="rail-user-role-label">
                    {role === 'host' ? 'Máy Chủ Giáo Viên' : 'Học Sinh / Thí Sinh'}
                  </div>
                </div>
                <div className="rail-menu-divider" />
                <button
                  type="button"
                  className="rail-menu-item"
                  onClick={() => {
                    setShowUserMenu(false);
                    setIsAvatarPickerOpen(true);
                  }}
                >
                  <Sparkles size={14} /> Đổi Avatar & Khung
                </button>
                <button
                  type="button"
                  className="rail-menu-action logout-action"
                  onClick={() => { setShowUserMenu(false); logout(); }}
                >
                  <LogOut size={14} />
                  <span>Đăng Xuất Tài Khoản</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* MAIN VIEWPORT CONTAINER */}
      <div className="desktop-main-wrapper">
        {/* Sub-header / Window Top Context Bar */}
        <header className="desktop-view-header">
          <div className="view-header-title-group">
            <button
              type="button"
              className="mobile-drawer-toggle btn btn-ghost btn-icon"
              onClick={() => setIsMobileDrawerOpen(true)}
              aria-label="Mở menu điều hướng"
              aria-expanded={isMobileDrawerOpen}
            >
              <Menu size={18} />
            </button>
            <span className="view-header-crumb" title="ChauCaoJudge" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600, color: 'var(--primary-light)', whiteSpace: 'nowrap', flexShrink: 0 }}>
              <img src="./logo.jpg" alt="" style={{ width: '16px', height: '16px', borderRadius: '3px', objectFit: 'contain', background: '#fff' }} />
              ChauCaoJudge
            </span>
            <ChevronRight size={14} className="crumb-separator" aria-hidden="true" />
            <h1 className="view-header-title" title={activeTitle}>{activeTitle}</h1>
          </div>

          <div className="view-header-actions">
            {!isElectron() && (
              <button
                type="button"
                onClick={handleDownloadDesktopClick}
                disabled={isDownloadingDesktop}
                className="btn btn-primary btn-sm header-download-btn"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  padding: '4px 10px',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
                title="Tải ứng dụng ChauCaoJudge Desktop cho máy tính (.exe / .AppImage)"
              >
                <Download size={13} />
                <span>{isDownloadingDesktop ? 'Đang kiểm tra...' : 'Tải App Desktop'}</span>
              </button>
            )}
            {desktopDownloadNotice && (
              <div
                role="status"
                style={{
                  position: 'fixed',
                  top: '56px',
                  right: '20px',
                  zIndex: 'var(--z-modal, 110)',
                  maxWidth: '380px',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  background: 'var(--bg-card)',
                  color: 'var(--text-main)',
                  border: '1px solid var(--accent-amber)',
                  boxShadow: 'var(--shadow-lg)',
                  fontSize: '0.82rem',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px'
                }}
              >
                <span style={{ flex: 1 }}>{desktopDownloadNotice}</span>
                <button
                  type="button"
                  aria-label="Đóng thông báo"
                  onClick={() => setDesktopDownloadNotice(null)}
                  style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '2px' }}
                >
                  <X size={14} />
                </button>
              </div>
            )}

            {/* Interactive Quick Command Palette Button */}
            <button
              type="button"
              className="shortcut-pill"
              onClick={() => {
                setIsCmdOpen(true);
                setCmdQuery('');
                setCmdSelectedIndex(0);
              }}
              style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', flexShrink: 0 }}
              title="Mở bảng điều hướng nhanh (Ctrl+K)"
            >
              <Search size={12} />
              <span className="shortcut-pill-label">Tìm nhanh</span>
              <kbd>Ctrl</kbd>+<kbd>K</kbd>
            </button>

            {/* 3-Way Quick Theme Switcher */}
            <ThemeSwitcher variant="compact" />

            {/* Secondary Utility Actions Menu */}
            <div ref={headerUtilsRef} className="header-utils-wrap" style={{ position: 'relative', flexShrink: 0 }}>
              <button
                type="button"
                data-testid="btn-header-utilities"
                onClick={() => setShowHeaderUtils((prev) => !prev)}
                className={`btn btn-sm ${showHeaderUtils ? 'btn-secondary' : 'btn-ghost'}`}
                aria-haspopup="menu"
                aria-expanded={showHeaderUtils}
                aria-label="Tiện ích & Cài đặt nhanh"
                title="Tiện ích, VFX Studio, Nhật ký cập nhật & Phím tắt"
                style={{
                  padding: '4px 8px',
                  minHeight: '26px',
                  fontSize: '0.74rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                <SlidersHorizontal size={13} />
                <span className="header-utils-label">Tiện ích</span>
              </button>

              {showHeaderUtils && (
                <div className="header-utils-menu glass-panel animate-fade-in" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="btn-open-vfx-studio"
                    className="rail-menu-item"
                    onClick={() => {
                      setShowHeaderUtils(false);
                      setIsVfxStudioOpen(true);
                    }}
                  >
                    <Sparkles size={14} style={{ color: 'var(--primary-light)' }} />
                    <span>VFX &amp; Custom Studio</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    data-testid="btn-open-update-logs"
                    className="rail-menu-item"
                    onClick={() => {
                      setShowHeaderUtils(false);
                      setIsUpdateLogsOpen(true);
                    }}
                  >
                    <History size={14} style={{ color: 'var(--primary-light)' }} />
                    <span>Update Logs v2.1.3</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className="rail-menu-item"
                    onClick={() => {
                      setShowHeaderUtils(false);
                      setIsShortcutsOpen(true);
                    }}
                  >
                    <HelpCircle size={14} />
                    <span>Phím tắt bàn phím (?)</span>
                  </button>

                  <div className="rail-menu-divider" />

                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={reducedMotion}
                    className="rail-menu-item"
                    onClick={() => {
                      toggleReducedMotion();
                    }}
                    style={{ justifyContent: 'space-between' }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <ZapOff size={14} style={{ color: reducedMotion ? 'var(--accent-amber)' : 'var(--text-secondary)' }} />
                      <span>Giảm hiệu ứng</span>
                    </span>
                    <span style={{ fontSize: '0.68rem', color: reducedMotion ? 'var(--accent-amber)' : 'var(--text-muted)', fontWeight: 700 }}>
                      {reducedMotion ? 'Bật' : 'Tắt'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Dynamic Workspace */}
        <main className="desktop-workspace">
          {children}
        </main>

        {/* Bottom Persistent Status Bar */}
        <StatusBar />
      </div>

      {/* Command Palette Modal (Ctrl+K) */}
      {isCmdOpen && (
        <div className="modal-overlay" onClick={() => setIsCmdOpen(false)} style={{ alignItems: 'flex-start', paddingTop: '12vh' }}>
          <div role="dialog" aria-modal="true" aria-label="Bảng điều hướng nhanh" className="cmdk-modal" onClick={e => e.stopPropagation()}>
            <div className="cmdk-input-wrap">
              <Search size={16} style={{ color: 'var(--primary-light)' }} />
              <input
                ref={cmdInputRef}
                type="text"
                className="cmdk-input"
                placeholder="Tìm màn hình hoặc lệnh nhanh"
                value={cmdQuery}
                onChange={e => {
                  setCmdQuery(e.target.value);
                  setCmdSelectedIndex(0);
                }}
                onKeyDown={e => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setCmdSelectedIndex(i => Math.min(i + 1, Math.max(0, filteredCommands.length - 1)));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setCmdSelectedIndex(i => Math.max(i - 1, 0));
                  } else if (e.key === 'Enter' && filteredCommands[cmdSelectedIndex]) {
                    e.preventDefault();
                    filteredCommands[cmdSelectedIndex].action();
                  }
                }}
              />
              <button type="button" aria-label="Đóng" className="btn btn-ghost btn-icon" onClick={() => setIsCmdOpen(false)} style={{ minHeight: '24px', minWidth: '24px', padding: '2px' }}>
                <X size={14} />
              </button>
            </div>

            <div className="cmdk-list">
              {filteredCommands.length === 0 ? (
                <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                  Không tìm thấy lệnh hoặc màn hình phù hợp với "{cmdQuery}".
                </div>
              ) : (
                filteredCommands.map((cmd, idx) => (
                  <button
                    key={cmd.id}
                    type="button"
                    className={`cmdk-item ${idx === cmdSelectedIndex ? 'active' : ''}`}
                    onMouseEnter={() => setCmdSelectedIndex(idx)}
                    onClick={cmd.action}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      {cmd.icon}
                      <span>{cmd.label}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      <span>{cmd.category}</span>
                      <CornerDownLeft size={12} />
                    </div>
                  </button>
                ))
              )}
            </div>

            <div style={{ padding: '8px 14px', background: 'var(--bg-surface-elevated)', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              <span>↑↓ để di chuyển • Enter để chọn • Esc để đóng</span>
              <span>ChauCaoJudge Command Palette</span>
            </div>
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Cheat-Sheet Modal (?) */}
      {isShortcutsOpen && (
        <div className="modal-overlay" onClick={() => setIsShortcutsOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="shortcuts-dialog-title"
            className="glass-panel animate-fade-in"
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '500px',
              padding: '20px',
              borderRadius: 'var(--radius-lg)',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-medium)',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Keyboard size={18} style={{ color: 'var(--primary-light)' }} aria-hidden="true" />
                <h2 id="shortcuts-dialog-title" style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-main)' }}>
                  Phím Tắt Bàn Phím
                </h2>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                aria-label="Đóng"
                onClick={() => setIsShortcutsOpen(false)}
                style={{ minHeight: '26px', minWidth: '26px', padding: '4px' }}
              >
                <X size={15} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {[
                { keys: 'Alt + 1..9', desc: 'Chuyển nhanh giữa các phân hệ trên thanh điều hướng' },
                { keys: 'Ctrl + K', desc: 'Mở bảng điều hướng & lệnh nhanh (Command Palette)' },
                { keys: 'Ctrl + Enter', desc: 'Chạy thử code với test mẫu (trong IDE / Làm bài)' },
                { keys: 'Ctrl + Shift + Enter', desc: 'Nộp bài chấm điểm (trong IDE / Làm bài)' },
                { keys: 'Alt + Q', desc: 'Chuyển nhanh giữa Đề bài và Trình soạn thảo' },
                { keys: 'Esc', desc: 'Đóng hộp thoại, menu hoặc bảng lệnh đang mở' },
                { keys: '?', desc: 'Mở hoặc đóng bảng hướng dẫn phím tắt này' },
              ].map((item) => (
                <div
                  key={item.keys}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    padding: '8px 10px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <span style={{ fontSize: '0.84rem', color: 'var(--text-main)' }}>{item.desc}</span>
                  <kbd
                    style={{
                      padding: '2px 7px',
                      borderRadius: '4px',
                      background: 'var(--bg-app)',
                      border: '1px solid var(--border-medium)',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      color: 'var(--primary-light)',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                    }}
                  >
                    {item.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Custom Theme Studio Modal (User & Admin) */}
      <CustomThemeStudioModal />

      {/* Global Pure-GPU 3D Celebration Overlay */}
      <Celebration3D />

      {/* Personal VFX Studio: Viewport Frame + Unified Ambient/Trail/Burst + Fullscreen Takeover + Settings Modal */}
      <ViewportVfxLayer
        equippedBorderId={equipped.viewport_border}
        equippedCursorTrailId={equipped.cursor_trail}
      />
      <FullscreenTakeoverCanvas equippedTakeoverId={equipped.screen_takeover} />
      <VfxStudioModal
        isOpen={isVfxStudioOpen}
        onClose={() => setIsVfxStudioOpen(false)}
        ownedItemIds={vfxOwnedIds}
        equipped={equipped}
        onEquipCosmetic={handleEquipVfxCosmetic}
      />

      {/* Esports Global Spectacle Top-Center Banner (auto-suppressed in Exam Focus) */}
      <GlobalEventBanner3D />

      {/* Interactive Avatar Upload/Crop + 12 Offline SVG Presets Modal */}
      <AvatarPickerModal
        isOpen={isAvatarPickerOpen}
        onClose={() => setIsAvatarPickerOpen(false)}
      />

      {/* Version Update Logs Modal (v2.1.0 vs v2.0.0) */}
      <UpdateLogsModal
        isOpen={isUpdateLogsOpen}
        onClose={() => setIsUpdateLogsOpen(false)}
      />

      {/* Global Student Monitor Broadcaster */}
      {role === 'user' && <StudentBroadcaster />}
    </div>
  );
};
export default DesktopShell;
