import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { useTheme, isReducedMotionActive } from '../../context/ThemeContext';
import { apiFetch } from '../../lib/api';
import { Achievement, Reward, RewardRedemption, StudentAchievement } from '../../types';
import {
  CODEFORCES_RARITIES,
  COSMETIC_ITEMS,
  COSMETIC_ITEM_BY_ID,
  CodeforcesRarity,
  CosmeticCategory,
  CosmeticItem,
  CosmeticsConfig,
  DEFAULT_FREE_ITEM_IDS,
  EMPTY_EQUIPPED_COSMETICS,
  EquippedCosmetics,
  PITY_THRESHOLDS,
  RARITY_BY_ID,
  getCosmeticPalette,
  isDefaultFreeItem,
  normalizeEquippedCosmetics
} from '../../types/cosmetics';
import { UserAvatar3D, CodeforcesNameplate, ProfileAuraWrapper } from '../../components/UserAvatar3D';
import { GiftBox3DModal, GiftBox3DRewardInfo } from '../../components/GiftBox3DModal';
import { GachaReveal3DModal, GachaRollResultItem, previewAcEffect3D } from '../../components/GachaReveal3DModal';
import {
  openVfxStudioModal,
  triggerFullscreenTakeover,
  type TakeoverEffectId,
} from '../../components/VfxStudio/vfxConfig';
import {
  Trophy,
  Gift,
  Flame,
  Star,
  CheckCircle2,
  Lock,
  Search,
  Filter,
  RefreshCw,
  ShoppingBag,
  Clock,
  Sparkles,
  Ticket,
  Gem,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Crown,
  Zap,
  Shield,
  Award,
  Play,
  AlertTriangle,
  X,
  Layers
} from 'lucide-react';

interface GachaHistoryEntry {
  id: number;
  itemId: string;
  itemName?: string;
  rarity: CodeforcesRarity;
  isDuplicate: boolean;
  shardsAwarded: number;
  triggeredPity?: string | null;
  createdAt: string;
}

interface CosmeticsMeState {
  points: number;
  shards: number;
  tickets: number;
  unclaimedBadgeCount: number;
  ownedItemIds: string[];
  equipped: EquippedCosmetics;
  avatarUrl: string | null;
  pity: {
    cm: number;
    master: number;
    gm: number;
    lgm: number;
  };
  totalPulls: number;
  history: GachaHistoryEntry[];
  config: CosmeticsConfig;
}

const DEFAULT_COSMETICS_STATE: CosmeticsMeState = {
  points: 0,
  shards: 0,
  tickets: 0,
  unclaimedBadgeCount: 0,
  ownedItemIds: [],
  equipped: { ...EMPTY_EQUIPPED_COSMETICS },
  avatarUrl: null,
  pity: { cm: 0, master: 0, gm: 0, lgm: 0 },
  totalPulls: 0,
  history: [],
  config: {
    gachaEnabled: true,
    singlePullPoints: 60,
    tenPullPoints: 540,
    allowAvatarUpload: true,
  },
};

gsap.registerPlugin(useGSAP);

const CATEGORY_TABS: Array<{ id: 'ALL' | CosmeticCategory; label: string }> = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'ac_effect', label: 'Hiệu ứng AC 3D' },
  { id: 'avatar_frame', label: 'Khung Avatar' },
  { id: 'nameplate', label: 'Tên Codeforces' },
  { id: 'profile_aura', label: 'Hào Quang' },
  { id: 'screen_takeover', label: 'Phủ Kín Màn Hình' },
  { id: 'viewport_border', label: 'Viền Màn Hình' },
  { id: 'cursor_trail', label: 'Vệt Chuột & Click' },
];

function formatPaletteStyleName(style?: string): string {
  if (!style) return 'Classic';
  return style
    .split('_')
    .map(w => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

const RARITY_TIER_ORDER: Record<CodeforcesRarity, number> = {
  newbie: 1,
  pupil: 2,
  specialist: 3,
  expert: 4,
  candidate_master: 5,
  master: 6,
  grandmaster: 7,
  legendary_grandmaster: 8,
};

interface FeaturedRelicSpotlight {
  id: 'lgm_prism' | 'lgm_sakura' | 'lgm_singularity' | 'gm_frost' | 'gm_solaris' | 'master_lotus';
  rarity: CodeforcesRarity;
  tabLabel: string;
  badgeText: string;
  headline: string;
  subtitle: string;
  frameId: string;
  nameplateId: string;
  auraId: string;
  acEffectId: string;
  acEffectName: string;
  fallbackPreset: string;
  accent: string;
  secondary: string;
  glow: string;
  bgGradient: string;
  borderColor: string;
}

const FEATURED_RELIC_SPOTLIGHTS: ReadonlyArray<FeaturedRelicSpotlight> = [
  {
    id: 'lgm_prism',
    rarity: 'legendary_grandmaster',
    tabLabel: '💎 LGM Prism',
    badgeText: '★ LGM 0.5% • PITY 80 • RANK-BREAK • BẢNG MÀU CELESTIAL PRISM',
    headline: 'LGM Celestial Prism Nova — Cầu Vồng Kim Cương 3D',
    subtitle: 'Siêu tân tinh đa sắc tím–lam–vàng kim: Khung Vương Miện Prism + Tên Cầu Vồng + AC Supernova 3D!',
    frameId: 'frame_lgm_celestial_prism',
    nameplateId: 'name_lgm_celestial_prism',
    auraId: 'aura_lgm_celestial_prism',
    acEffectId: 'ac_lgm_celestial_prism',
    acEffectName: 'LGM Celestial Prism Nova',
    fallbackPreset: 'preset:lgm_crown',
    accent: '#a855f7',
    secondary: '#38bdf8',
    glow: 'rgba(236, 72, 153, 0.72)',
    bgGradient: 'linear-gradient(135deg, rgba(19, 9, 36, 0.96) 0%, rgba(107, 33, 168, 0.78) 48%, rgba(14, 116, 144, 0.72) 100%)',
    borderColor: 'rgba(192, 132, 252, 0.78)',
  },
  {
    id: 'lgm_sakura',
    rarity: 'legendary_grandmaster',
    tabLabel: '🌸 LGM Sakura',
    badgeText: '★ LGM 0.5% • PITY 80 • RANK-BREAK • BẢNG MÀU SAKURA DRAGON',
    headline: 'LGM Sakura Cyber Dragon — Lôi Long Anh Đào 3D',
    subtitle: 'Vàng hồng–anh đào kết hợp lôi long đỏ thẫm: Khung Lôi Long + Tên Sakura + Cyber Strike AC 3D!',
    frameId: 'frame_lgm_sakura_dragon',
    nameplateId: 'name_lgm_sakura_dragon',
    auraId: 'aura_lgm_sakura_dragon',
    acEffectId: 'ac_lgm_sakura_dragon',
    acEffectName: 'LGM Sakura Cyber Dragon',
    fallbackPreset: 'preset:coder_cat',
    accent: '#f43f5e',
    secondary: '#f9a8d4',
    glow: 'rgba(251, 113, 133, 0.74)',
    bgGradient: 'linear-gradient(135deg, rgba(28, 7, 18, 0.96) 0%, rgba(159, 18, 57, 0.8) 52%, rgba(88, 28, 54, 0.94) 100%)',
    borderColor: 'rgba(249, 168, 212, 0.76)',
  },
  {
    id: 'lgm_singularity',
    rarity: 'legendary_grandmaster',
    tabLabel: '👑 LGM Singularity',
    badgeText: '★ LGM 0.5% • PITY 80 • RANK-BREAK • BIỂU TƯỢNG ĐEN–ĐỎ',
    headline: 'LGM Black–Red Singularity — Hố Đen Huyền Thoại',
    subtitle: 'Trọn bộ Đen–Đỏ kinh điển: Khung Vương Miện 3D + Tên LGM + Hố Đen AC Singularity + Hào Quang!',
    frameId: 'frame_lgm',
    nameplateId: 'name_lgm',
    auraId: 'aura_lgm',
    acEffectId: 'ac_lgm_singularity',
    acEffectName: 'LGM Singularity 3D',
    fallbackPreset: 'preset:lgm_crown',
    accent: '#ef4444',
    secondary: '#09090b',
    glow: 'rgba(239, 68, 68, 0.72)',
    bgGradient: 'linear-gradient(135deg, rgba(10, 10, 15, 0.96) 0%, rgba(127, 29, 29, 0.82) 55%, rgba(24, 6, 10, 0.95) 100%)',
    borderColor: 'rgba(239, 68, 68, 0.75)',
  },
  {
    id: 'gm_frost',
    rarity: 'grandmaster',
    tabLabel: '❄️ GM Frost',
    badgeText: 'GM 1.5% • PITY 50 • RANK-BREAK • BẢNG MÀU ABYSSAL FROST',
    headline: 'GM Abyssal Frost — Bão Băng Bạch Kim 3D',
    subtitle: 'Băng tinh–bạch kim sắc lạnh bậc Đại Kiện Tướng: Khung Quỹ Đạo Băng + Tên Frost + Bão Băng AC 3D!',
    frameId: 'frame_gm_abyssal_frost',
    nameplateId: 'name_gm_abyssal_frost',
    auraId: 'aura_gm_abyssal_frost',
    acEffectId: 'ac_gm_abyssal_frost',
    acEffectName: 'Abyssal Frost Nova',
    fallbackPreset: 'preset:astro_kid',
    accent: '#38bdf8',
    secondary: '#e2e8f0',
    glow: 'rgba(14, 165, 233, 0.72)',
    bgGradient: 'linear-gradient(135deg, rgba(8, 20, 38, 0.96) 0%, rgba(12, 74, 110, 0.84) 55%, rgba(15, 23, 42, 0.95) 100%)',
    borderColor: 'rgba(125, 211, 252, 0.78)',
  },
  {
    id: 'gm_solaris',
    rarity: 'grandmaster',
    tabLabel: '☀️ GM Solaris',
    badgeText: 'GM 1.5% • PITY 50 • RANK-BREAK • BẢNG MÀU SOLARIS GOLD',
    headline: 'GM Solaris Imperial Gold — Vương Quang Hoàng Kim',
    subtitle: 'Hoàng kim–ngà voi rực chói uy nghi bậc GM: Khung Solaris + Tên Hoàng Kim + Supernova Ánh Dương!',
    frameId: 'frame_gm_solaris_gold',
    nameplateId: 'name_gm_solaris_gold',
    auraId: 'aura_gm_solaris_gold',
    acEffectId: 'ac_gm_solaris_gold',
    acEffectName: 'Solaris Imperial Gold',
    fallbackPreset: 'preset:coder_shiba',
    accent: '#eab308',
    secondary: '#fef9c3',
    glow: 'rgba(250, 204, 21, 0.72)',
    bgGradient: 'linear-gradient(135deg, rgba(28, 19, 4, 0.96) 0%, rgba(133, 77, 14, 0.84) 55%, rgba(42, 26, 5, 0.95) 100%)',
    borderColor: 'rgba(253, 224, 71, 0.78)',
  },
  {
    id: 'master_lotus',
    rarity: 'master',
    tabLabel: '🪷 Master Lotus',
    badgeText: '🔥 MASTER 3.5% • PITY 25 • BẢNG MÀU EMERALD LOTUS',
    headline: 'Master Emerald Lotus — Sen Ngọc Bích Dát Vàng',
    subtitle: 'Ngọc bích–vàng kim tinh xảo bậc Master: Khung Sen Ngọc 3D + Tên Dát Vàng + Sóng Xung Kích AC 3D!',
    frameId: 'frame_master_emerald_lotus',
    nameplateId: 'name_master_emerald_lotus',
    auraId: 'aura_master_emerald_lotus',
    acEffectId: 'ac_master_emerald_lotus',
    acEffectName: 'Emerald Lotus Bloom',
    fallbackPreset: 'preset:matcha_mochi',
    accent: '#10b981',
    secondary: '#fbbf24',
    glow: 'rgba(16, 185, 129, 0.72)',
    bgGradient: 'linear-gradient(135deg, rgba(6, 28, 22, 0.96) 0%, rgba(6, 95, 70, 0.84) 55%, rgba(20, 40, 26, 0.95) 100%)',
    borderColor: 'rgba(110, 231, 183, 0.76)',
  },
];

const LOADOUT_SLOTS: ReadonlyArray<{
  category: CosmeticCategory;
  label: string;
  shortLabel: string;
}> = [
  { category: 'ac_effect', label: 'Hiệu ứng AC 3D', shortLabel: 'AC Effect' },
  { category: 'avatar_frame', label: 'Khung Avatar 3D', shortLabel: 'Avatar Frame' },
  { category: 'nameplate', label: 'Tên Codeforces', shortLabel: 'Nameplate' },
  { category: 'profile_aura', label: 'Hào Quang Hồ Sơ', shortLabel: 'Profile Aura' },
];

function renderAcEmblemIcon(rarity: CodeforcesRarity, size = 24) {
  switch (rarity) {
    case 'legendary_grandmaster':
      return <Crown size={size} />;
    case 'grandmaster':
    case 'master':
      return <Flame size={size} />;
    case 'candidate_master':
      return <Sparkles size={size} />;
    case 'expert':
      return <Shield size={size} />;
    case 'specialist':
      return <Zap size={size} />;
    default:
      return <Award size={size} />;
  }
}

export const BadgesView: React.FC = () => {
  const { user } = useAuth();
  const { serverUrl, socket } = useNetwork();
  const { ui3dLevel, reducedMotion, toggleReducedMotion } = useTheme();

  const [activeTab, setActiveTab] = useState<'achievements' | 'quests' | 'gacha' | 'effects' | 'rewards'>('achievements');
  const [questsState, setQuestsState] = useState<{
    todayKey: string;
    weekKey: string;
    totalAcProblems: number;
    shardToTicketRate: number;
    claimableCount: number;
    quests: Array<{
      id: string;
      questKey: string;
      cadence: 'daily' | 'weekly' | 'milestone';
      title: string;
      description: string;
      progress: number;
      target: number;
      rewardPoints: number;
      rewardTickets: number;
      claimed: boolean;
      claimable: boolean;
    }>;
    milestones: Array<{
      id: string;
      questKey: string;
      cadence: 'milestone';
      title: string;
      description: string;
      progress: number;
      target: number;
      rewardPoints: number;
      rewardTickets: number;
      claimed: boolean;
      claimable: boolean;
    }>;
  } | null>(null);
  const [claimingQuestId, setClaimingQuestId] = useState<string | null>(null);
  const [exchangingShards, setExchangingShards] = useState(false);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [studentAchievements, setStudentAchievements] = useState<StudentAchievement[]>([]);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [myRedemptions, setMyRedemptions] = useState<RewardRedemption[]>([]);
  const [myPoints, setMyPoints] = useState<number>(user?.points || 0);
  const [loading, setLoading] = useState(true);

  // Cosmetics & Gacha state
  const [cosmetics, setCosmetics] = useState<CosmeticsMeState>(DEFAULT_COSMETICS_STATE);
  const [catalogItems, setCatalogItems] = useState<CosmeticItem[]>([...COSMETIC_ITEMS]);
  const [gachaCurrency, setGachaCurrency] = useState<'tickets' | 'points'>('tickets');
  const [rollingCount, setRollingCount] = useState<1 | 10 | null>(null);
  const [claimingTickets, setClaimingTickets] = useState(false);
  const [buyingItemId, setBuyingItemId] = useState<string | null>(null);
  const [equippingItemId, setEquippingItemId] = useState<string | null>(null);
  const [showGachaHistory, setShowGachaHistory] = useState(false);

  // Gacha 3D Reveal Modal state
  const [gachaModalResults, setGachaModalResults] = useState<GachaRollResultItem[]>([]);
  const [isGachaModalOpen, setIsGachaModalOpen] = useState(false);

  // 3D Collector Loadout Showcase Theater & Featured Relic Carousel
  const [isLoadoutShowcaseOpen, setIsLoadoutShowcaseOpen] = useState(false);
  const [autoFireLoadoutAc, setAutoFireLoadoutAc] = useState(false);
  const [featuredRelicIdx, setFeaturedRelicIdx] = useState(0);
  const [isRelicHoverPaused, setIsRelicHoverPaused] = useState(false);

  // Effects Shop & Wardrobe Filters
  const [effectCategoryFilter, setEffectCategoryFilter] = useState<'ALL' | CosmeticCategory>('ALL');
  const [effectRarityFilter, setEffectRarityFilter] = useState<'ALL' | CodeforcesRarity>('ALL');
  const [effectSearchQuery, setEffectSearchQuery] = useState('');
  const [ownedOnlyFilter, setOwnedOnlyFilter] = useState(false);

  // GSAP Scope Refs
  const badgesScopeRef = useRef<HTMLDivElement | null>(null);
  const showcaseScopeRef = useRef<HTMLDivElement | null>(null);

  // Toast feedback
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Filter states for achievements
  const [searchAch, setSearchAch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNLOCKED' | 'LOCKED'>('ALL');

  // Redemption in progress & 3D Gift Box Modal
  const [redeemingRewardId, setRedeemingRewardId] = useState<string | null>(null);
  const [giftBoxReward, setGiftBoxReward] = useState<GiftBox3DRewardInfo | null>(null);
  // 3D 180° Flippable Medal state
  const [flippedIds, setFlippedIds] = useState<Set<string>>(() => new Set());

  const toggleFlipMedal = (id: string) => {
    setFlippedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const applyCosmeticsMePayload = useCallback((data: any) => {
    if (!data || typeof data !== 'object') return;
    setCosmetics(prev => ({
      points: typeof data.points === 'number' ? data.points : prev.points,
      shards: typeof data.shards === 'number' ? data.shards : prev.shards,
      tickets: typeof data.tickets === 'number' ? data.tickets : prev.tickets,
      unclaimedBadgeCount:
        typeof data.unclaimedBadgeCount === 'number'
          ? data.unclaimedBadgeCount
          : typeof data.claimableBadgeCount === 'number'
          ? data.claimableBadgeCount
          : prev.unclaimedBadgeCount,
      ownedItemIds: Array.isArray(data.ownedItemIds) ? data.ownedItemIds : prev.ownedItemIds,
      equipped: data.equipped ? normalizeEquippedCosmetics(data.equipped) : prev.equipped,
      avatarUrl: data.avatarUrl !== undefined ? data.avatarUrl : prev.avatarUrl,
      pity: data.pity
        ? {
            cm: Number(data.pity.cm) || 0,
            master: Number(data.pity.master) || 0,
            gm: Number(data.pity.gm) || 0,
            lgm: Number(data.pity.lgm) || 0,
          }
        : prev.pity,
      totalPulls: typeof data.totalPulls === 'number' ? data.totalPulls : prev.totalPulls,
      history: Array.isArray(data.history) ? data.history : prev.history,
      config: data.config
        ? {
            gachaEnabled: data.config.gachaEnabled !== false,
            singlePullPoints: Number(data.config.singlePullPoints) || 60,
            tenPullPoints: Number(data.config.tenPullPoints) || 540,
            allowAvatarUpload: data.config.allowAvatarUpload !== false,
          }
        : prev.config,
    }));
    if (typeof data.points === 'number') {
      setMyPoints(data.points);
    }
  }, []);

  const fetchCosmeticsOnly = useCallback(async () => {
    try {
      const res = await apiFetch(`${serverUrl}/api/cosmetics/me`);
      if (res.ok) {
        const data = await res.json();
        applyCosmeticsMePayload(data);
      }
    } catch (err) {
      console.error('Error refreshing cosmetics:', err);
    }
  }, [serverUrl, applyCosmeticsMePayload]);

  const fetchData = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [achRes, myAchRes, rewRes, redRes, cosMeRes, cosCatRes, questsRes] = await Promise.all([
        apiFetch(`${serverUrl}/api/achievements`),
        apiFetch(`${serverUrl}/api/student/achievements`),
        apiFetch(`${serverUrl}/api/rewards`),
        apiFetch(`${serverUrl}/api/rewards/redemptions`),
        apiFetch(`${serverUrl}/api/cosmetics/me`).catch(() => null),
        apiFetch(`${serverUrl}/api/cosmetics/catalog`).catch(() => null),
        apiFetch(`${serverUrl}/api/cosmetics/quests`).catch(() => null),
      ]);

      if (achRes.ok) {
        setAchievements(await achRes.json());
      }
      if (myAchRes.ok) {
        const myData = await myAchRes.json();
        setStudentAchievements(myData.earned || []);
        if (myData.points !== undefined) {
          setMyPoints(myData.points);
        }
        if (myData.points !== undefined || myData.streak !== undefined) {
          window.dispatchEvent(
            new CustomEvent('schooljudge:user-stats-updated', {
              detail: {
                ...(myData.points !== undefined ? { points: myData.points } : {}),
                ...(myData.streak !== undefined ? { streak: myData.streak } : {}),
              },
            })
          );
        }
      }
      if (rewRes.ok) {
        setRewards(await rewRes.json());
      }
      if (redRes.ok) {
        setMyRedemptions(await redRes.json());
      }
      if (cosMeRes && cosMeRes.ok) {
        applyCosmeticsMePayload(await cosMeRes.json());
      }
      if (cosCatRes && cosCatRes.ok) {
        const catData = await cosCatRes.json();
        if (Array.isArray(catData?.items) && catData.items.length > 0) {
          setCatalogItems(catData.items);
        }
        if (catData?.config) {
          setCosmetics(prev => ({
            ...prev,
            config: {
              gachaEnabled: catData.config.gachaEnabled !== false,
              singlePullPoints: Number(catData.config.singlePullPoints) || 60,
              tenPullPoints: Number(catData.config.tenPullPoints) || 540,
              allowAvatarUpload: catData.config.allowAvatarUpload !== false,
            }
          }));
        }
      }
      if (questsRes && questsRes.ok) {
        setQuestsState(await questsRes.json());
      }
    } catch (e) {
      console.error('Error fetching gamification data:', e);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [serverUrl, applyCosmeticsMePayload]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Realtime sync via Socket.IO & Window profile-cosmetics-updated event
  useEffect(() => {
    const handleProfileUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<any>).detail;
      if (!detail || !user?.id || detail.userId === user.id) {
        setCosmetics(prev => ({
          ...prev,
          avatarUrl: detail?.avatarUrl !== undefined ? detail.avatarUrl : prev.avatarUrl,
          equipped: detail?.equipped ? normalizeEquippedCosmetics(detail.equipped) : prev.equipped,
        }));
      }
    };
    window.addEventListener('schooljudge:profile-cosmetics-updated', handleProfileUpdated);

    if (!socket) {
      return () => {
        window.removeEventListener('schooljudge:profile-cosmetics-updated', handleProfileUpdated);
      };
    }

    const handleUnlocked = (item: any) => {
      if (item && item.achievementId) {
        setStudentAchievements(prev => {
          if (prev.some(sa => sa.achievementId === item.achievementId)) return prev;
          return [...prev, item];
        });
        fetchData(true);
      }
    };
    const handleTicketsGranted = (payload: any) => {
      if (payload?.amount) {
        showToast('success', `Bạn vừa nhận +${payload.amount} Vé Quay Gacha từ Giáo viên!`);
      }
      fetchCosmeticsOnly();
    };
    const handleConfigUpdated = (cfg: any) => {
      if (cfg && typeof cfg === 'object') {
        setCosmetics(prev => ({
          ...prev,
          config: {
            gachaEnabled: cfg.gachaEnabled !== false,
            singlePullPoints: Number(cfg.singlePullPoints) || prev.config.singlePullPoints,
            tenPullPoints: Number(cfg.tenPullPoints) || prev.config.tenPullPoints,
            allowAvatarUpload: cfg.allowAvatarUpload !== false,
          }
        }));
      }
    };

    socket.on('achievement:unlocked', handleUnlocked);
    socket.on('cosmetics:tickets_granted', handleTicketsGranted);
    socket.on('cosmetics:config_updated', handleConfigUpdated);
    return () => {
      window.removeEventListener('schooljudge:profile-cosmetics-updated', handleProfileUpdated);
      socket.off('achievement:unlocked', handleUnlocked);
      socket.off('cosmetics:tickets_granted', handleTicketsGranted);
      socket.off('cosmetics:config_updated', handleConfigUpdated);
    };
  }, [socket, user?.id, fetchData, fetchCosmeticsOnly, showToast]);

  // Auto-select currency: default to tickets when user has tickets, or points if 0 tickets
  useEffect(() => {
    if (cosmetics.tickets > 0) {
      setGachaCurrency('tickets');
    }
  }, [cosmetics.tickets]);

  // ── CLAIM BADGE -> GACHA TICKETS ──
  const handleClaimBadgeTickets = async () => {
    try {
      setClaimingTickets(true);
      const res = await apiFetch(`${serverUrl}/api/cosmetics/claim-badge-tickets`, {
        method: 'POST',
      });
      const data = await res.json();
      if (res.ok) {
        const claimed = Number(data.claimedCount) || 0;
        setCosmetics(prev => ({
          ...prev,
          tickets: typeof data.tickets === 'number' ? data.tickets : prev.tickets + claimed,
          unclaimedBadgeCount: typeof data.unclaimedBadgeCount === 'number' ? data.unclaimedBadgeCount : 0,
        }));
        showToast('success', claimed > 0 ? `Đã nhận +${claimed} Vé Quay Gacha miễn phí!` : 'Tất cả huy hiệu đã được đổi vé quay!');
      } else {
        showToast('error', data.error || 'Không thể nhận vé quay lúc này.');
      }
    } catch (err: any) {
      showToast('error', err?.message || 'Lỗi kết nối máy chủ');
    } finally {
      setClaimingTickets(false);
    }
  };

  // ── CLAIM DAILY / WEEKLY QUEST OR AC MILESTONE ──
  const handleClaimQuest = async (questId: string) => {
    try {
      setClaimingQuestId(questId);
      const res = await apiFetch(`${serverUrl}/api/cosmetics/quests/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questId }),
      });
      const data = await res.json();
      if (res.ok) {
        if (data.questsState) setQuestsState(data.questsState);
        if (data.state) applyCosmeticsMePayload(data.state);
        if (typeof data.points === 'number') {
          setMyPoints(data.points);
          window.dispatchEvent(
            new CustomEvent('schooljudge:user-stats-updated', {
              detail: { points: data.points },
            })
          );
        }
        const ptsText = data.claimedQuest?.rewardPoints ? `+${data.claimedQuest.rewardPoints} điểm` : '';
        const tktText = data.claimedQuest?.rewardTickets ? `+${data.claimedQuest.rewardTickets} Vé` : '';
        const rewardLabel = [ptsText, tktText].filter(Boolean).join(' · ');
        showToast('success', `Đã nhận thưởng "${data.claimedQuest?.title || 'Nhiệm vụ'}": ${rewardLabel}`);
      } else {
        showToast('error', data.error || 'Không thể nhận thưởng nhiệm vụ lúc này.');
      }
    } catch (err: any) {
      showToast('error', err?.message || 'Lỗi kết nối máy chủ');
    } finally {
      setClaimingQuestId(null);
    }
  };

  // ── EXCHANGE EXCESS SHARDS -> GACHA TICKETS ──
  const handleExchangeShards = async (count: number) => {
    try {
      setExchangingShards(true);
      const res = await apiFetch(`${serverUrl}/api/cosmetics/exchange-shards`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ count }),
      });
      const data = await res.json();
      if (res.ok) {
        if (data.state) applyCosmeticsMePayload(data.state);
        showToast('success', `Đã đổi ${data.shardsSpent} Shard lấy +${data.exchangedTickets} Vé Quay Gacha!`);
      } else {
        showToast('error', data.error || 'Không thể đổi Mảnh Tinh Hoa lúc này.');
      }
    } catch (err: any) {
      showToast('error', err?.message || 'Lỗi kết nối máy chủ');
    } finally {
      setExchangingShards(false);
    }
  };

  // ── ROLL GACHA x1 / x10 ──
  const handleRollGacha = async (count: 1 | 10) => {
    if (!cosmetics.config.gachaEnabled) {
      showToast('error', 'Tính năng Gacha đang được Quản trị viên tạm đóng.');
      return;
    }
    const costPoints = count === 10 ? cosmetics.config.tenPullPoints : cosmetics.config.singlePullPoints;
    if (gachaCurrency === 'tickets' && cosmetics.tickets < count) {
      showToast('error', `Bạn cần ${count} Vé Quay (hiện có ${cosmetics.tickets} vé). Hãy chuyển sang Dùng Điểm hoặc nhận vé từ Huy hiệu!`);
      return;
    }
    if (gachaCurrency === 'points' && myPoints < costPoints) {
      showToast('error', `Bạn cần ${costPoints} điểm thưởng (hiện có ${myPoints} điểm).`);
      return;
    }

    try {
      setRollingCount(count);
      const res = await apiFetch(`${serverUrl}/api/cosmetics/gacha/roll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ count, currency: gachaCurrency }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Không thể quay Gacha.');
        return;
      }

      const mappedResults: GachaRollResultItem[] = (Array.isArray(data.results) ? data.results : []).map((r: any) => {
        const fallbackItem = COSMETIC_ITEM_BY_ID[r.itemId];
        return {
          itemId: r.itemId,
          category: r.category || r.item?.category || fallbackItem?.category || 'ac_effect',
          rarity: r.rarity || r.item?.rarity || fallbackItem?.rarity || 'newbie',
          name: r.name || r.item?.name || fallbackItem?.name || r.itemId,
          description: r.description || r.item?.description || fallbackItem?.description || '',
          palette: r.palette || r.item?.palette || fallbackItem?.palette || getCosmeticPalette(r.itemId),
          isDuplicate: Boolean(r.isDuplicate),
          shardsAwarded: Number(r.shardsAwarded) || 0,
          triggeredPity: r.triggeredPity || null,
        };
      });

      applyCosmeticsMePayload(data);
      setGachaModalResults(mappedResults);
      setIsGachaModalOpen(true);
      // Refresh full history silently
      void fetchCosmeticsOnly();
    } catch (err: any) {
      showToast('error', err?.message || 'Lỗi kết nối khi quay Gacha');
    } finally {
      setRollingCount(null);
    }
  };

  // ── BUY COSMETIC IN SHOP (SHARDS / POINTS) ──
  const handleBuyCosmetic = async (item: CosmeticItem, currency: 'shards' | 'points') => {
    try {
      setBuyingItemId(item.id);
      const res = await apiFetch(`${serverUrl}/api/cosmetics/shop/buy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId: item.id, currency }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Không thể đổi vật phẩm này.');
        return;
      }
      applyCosmeticsMePayload(data);
      showToast('success', `Đã mở khóa "${item.name}"! Bạn có thể trang bị ngay.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Lỗi mạng khi đổi vật phẩm');
    } finally {
      setBuyingItemId(null);
    }
  };

  // ── EQUIP / UNEQUIP COSMETIC ──
  const handleEquipCosmetic = async (category: CosmeticCategory, itemId: string | null) => {
    try {
      setEquippingItemId(itemId || `unequip_${category}`);
      const res = await apiFetch(`${serverUrl}/api/cosmetics/equip`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, itemId }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Không thể trang bị vật phẩm.');
        return;
      }
      const nextEquipped = normalizeEquippedCosmetics(data.equipped);
      setCosmetics(prev => ({
        ...prev,
        equipped: nextEquipped,
        avatarUrl: data.avatarUrl !== undefined ? data.avatarUrl : prev.avatarUrl,
      }));
      // Broadcast locally so Sidebar / Profile strip reflects instantaneously
      window.dispatchEvent(
        new CustomEvent('schooljudge:profile-cosmetics-updated', {
          detail: { userId: user?.id, avatarUrl: data.avatarUrl ?? cosmetics.avatarUrl, equipped: nextEquipped }
        })
      );
      showToast('success', itemId ? `Đã trang bị "${COSMETIC_ITEM_BY_ID[itemId]?.name || itemId}"!` : 'Đã gỡ trang bị.');
    } catch (err: any) {
      showToast('error', err?.message || 'Lỗi mạng khi trang bị');
    } finally {
      setEquippingItemId(null);
    }
  };

  // ── REDEEM PHYSICAL REWARD ──
  const handleRedeemReward = async (reward: Reward) => {
    if (myPoints < reward.pointsRequired) {
      showToast('error', `Bạn cần thêm ${reward.pointsRequired - myPoints} điểm để đổi ${reward.name}`);
      return;
    }
    if (reward.stock <= 0) {
      showToast('error', 'Phần thưởng này hiện đã hết hàng trong kho!');
      return;
    }
    if (!confirm(`Bạn có chắc chắn muốn dùng ${reward.pointsRequired} điểm để đổi "${reward.name}"?`)) {
      return;
    }

    try {
      setRedeemingRewardId(reward.id);
      const res = await apiFetch(`${serverUrl}/api/rewards/${reward.id}/redeem`, {
        method: 'POST',
      });

      if (res.ok) {
        const result = await res.json();
        setMyPoints(result.remainingPoints);
        setMyRedemptions(prev => [result.redemption, ...prev]);
        setRewards(prev => prev.map(r => r.id === reward.id ? { ...r, stock: Math.max(0, r.stock - 1) } : r));
        setGiftBoxReward({
          name: reward.name,
          icon: reward.icon || '🎁',
          pointsSpent: reward.pointsRequired,
          redemptionCode: result.redemption?.id ? String(result.redemption.id).slice(0, 8).toUpperCase() : undefined,
          status: result.redemption?.status || 'PENDING',
          isPreview: false,
        });
      } else {
        const err = await res.json();
        showToast('error', `Không thể đổi quà: ${err.error || 'Lỗi xử lý'}`);
      }
    } catch (e: any) {
      showToast('error', e.message || 'Lỗi mạng');
    } finally {
      setRedeemingRewardId(null);
    }
  };

  const unlockedMap = useMemo(() => new Map(studentAchievements.map(sa => [sa.achievementId, sa])), [studentAchievements]);
  const unlockedIds = useMemo(() => new Set(unlockedMap.keys()), [unlockedMap]);
  const ownedSet = useMemo(() => new Set(cosmetics.ownedItemIds), [cosmetics.ownedItemIds]);

  const filteredAchievements = useMemo(() => {
    return achievements.filter(ach => {
      if (!ach.isActive) return false;
      const isUnlocked = unlockedIds.has(ach.id);
      if (statusFilter === 'UNLOCKED' && !isUnlocked) return false;
      if (statusFilter === 'LOCKED' && isUnlocked) return false;
      if (categoryFilter !== 'ALL' && ach.category !== categoryFilter) return false;
      if (searchAch.trim()) {
        const q = searchAch.toLowerCase().trim();
        if (!(ach.name || '').toLowerCase().includes(q) && !(ach.description || '').toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [achievements, unlockedIds, statusFilter, categoryFilter, searchAch]);

  const filteredCosmeticItems = useMemo(() => {
    const q = effectSearchQuery.trim().toLowerCase();
    return catalogItems.filter(item => {
      if (effectCategoryFilter !== 'ALL' && item.category !== effectCategoryFilter) return false;
      if (effectRarityFilter !== 'ALL' && item.rarity !== effectRarityFilter) return false;
      if (ownedOnlyFilter && !ownedSet.has(item.id)) return false;
      if (q) {
        const pal = item.palette || getCosmeticPalette(item.id);
        const rMeta = RARITY_BY_ID[item.rarity];
        const haystack = [
          item.name,
          item.description,
          item.id,
          pal?.style?.replace(/_/g, ' ') || '',
          rMeta?.label || '',
          rMeta?.shortLabel || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [catalogItems, effectCategoryFilter, effectRarityFilter, effectSearchQuery, ownedOnlyFilter, ownedSet]);

  const getRarityConfig = (rarity: string) => {
    switch (rarity) {
      case 'LEGENDARY': return { label: 'Huyền Thoại', color: 'var(--status-wa-text)', bg: 'var(--status-wa-bg)', border: 'var(--status-wa-border)' };
      case 'EPIC': return { label: 'Sử Thi', color: 'var(--accent-purple)', bg: 'var(--status-re-bg)', border: 'var(--status-re-border)' };
      case 'RARE': return { label: 'Hiếm', color: 'var(--accent-cyan)', bg: 'var(--primary-subtle)', border: 'var(--border-medium)' };
      default: return { label: 'Phổ Thông', color: 'var(--medal-silver-text)', bg: 'var(--bg-surface-elevated)', border: 'var(--border-subtle)' };
    }
  };

  const displayName = user?.fullName || user?.username || 'Học Sinh';
  const effectiveAvatarUrl = cosmetics.avatarUrl ?? (user as any)?.avatarUrl ?? null;
  const openAvatarPicker = () => {
    window.dispatchEvent(new Event('schooljudge-open-avatar-picker'));
  };

  // Highest equipped Codeforces rarity for Champion Stage spotlight tint
  const highestEquippedRarity = useMemo<CodeforcesRarity>(() => {
    let best: CodeforcesRarity = 'newbie';
    const slots: Array<string | null> = [
      cosmetics.equipped.ac_effect,
      cosmetics.equipped.avatar_frame,
      cosmetics.equipped.nameplate,
      cosmetics.equipped.profile_aura,
    ];
    for (const id of slots) {
      if (!id) continue;
      const item = COSMETIC_ITEM_BY_ID[id];
      if (item && RARITY_TIER_ORDER[item.rarity] > RARITY_TIER_ORDER[best]) {
        best = item.rarity;
      }
    }
    return best;
  }, [cosmetics.equipped]);

  const activeEquippedAcItem = cosmetics.equipped.ac_effect
    ? COSMETIC_ITEM_BY_ID[cosmetics.equipped.ac_effect] || null
    : null;

  const fireEquippedAcShowcase = useCallback(() => {
    const targetId = activeEquippedAcItem?.id || 'ac_newbie_spark';
    const targetName = activeEquippedAcItem?.name || 'Newbie Silver Spark (Mặc định)';
    previewAcEffect3D(targetId, targetName);
  }, [activeEquippedAcItem]);

  // Escape closes Loadout Showcase Theater; optional auto-fire AC effect on open
  useEffect(() => {
    if (!isLoadoutShowcaseOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsLoadoutShowcaseOpen(false);
    };
    window.addEventListener('keydown', onKey);
    let fireTimer: number | null = null;
    if (autoFireLoadoutAc) {
      fireTimer = window.setTimeout(() => {
        fireEquippedAcShowcase();
      }, 240);
    }
    return () => {
      window.removeEventListener('keydown', onKey);
      if (fireTimer !== null) window.clearTimeout(fireTimer);
    };
  }, [isLoadoutShowcaseOpen, autoFireLoadoutAc, fireEquippedAcShowcase]);

  // Gentle auto-rotation for Tab 2 Featured Relic Carousel (pauses on hover & reduced motion)
  useEffect(() => {
    if (activeTab !== 'gacha' || isRelicHoverPaused) return;
    if (ui3dLevel === 'off' || isReducedMotionActive()) return;
    const id = window.setInterval(() => {
      setFeaturedRelicIdx(prev => (prev + 1) % FEATURED_RELIC_SPOTLIGHTS.length);
    }, 6800);
    return () => window.clearInterval(id);
  }, [activeTab, isRelicHoverPaused, ui3dLevel]);

  // Zero-re-render 3D Holo mouse-tilt for Champion Card & Featured Relic Banner
  const handleShowcaseHoloMove = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      if (ui3dLevel === 'off' || isReducedMotionActive()) return;
      const el = e.currentTarget;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      const ry = ((px - 0.5) * 16).toFixed(2);
      const rx = ((0.5 - py) * 14).toFixed(2);
      el.style.setProperty('--rx', `${rx}deg`);
      el.style.setProperty('--ry', `${ry}deg`);
      el.style.setProperty('--mx', `${Math.round(px * 100)}%`);
      el.style.setProperty('--my', `${Math.round(py * 100)}%`);
    },
    [ui3dLevel]
  );

  const handleShowcaseHoloLeave = useCallback((e: React.MouseEvent<HTMLElement>) => {
    const el = e.currentTarget;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--mx', '50%');
    el.style.setProperty('--my', '50%');
  }, []);

  const activeRelic = FEATURED_RELIC_SPOTLIGHTS[featuredRelicIdx] || FEATURED_RELIC_SPOTLIGHTS[0];
  const showcaseTopRarityMeta = RARITY_BY_ID[highestEquippedRarity] || RARITY_BY_ID.newbie;
  const isShowcaseTopLgm = highestEquippedRarity === 'legendary_grandmaster';

  // GSAP staggered entrance on tab switches (transform + autoAlpha only, guarded by 3D/reduced-motion/exam-focus)
  useGSAP(
    () => {
      if (
        ui3dLevel === 'off' ||
        isReducedMotionActive() ||
        document.documentElement.getAttribute('data-exam-focus') === 'true'
      ) {
        return;
      }
      gsap.from('.badges-tab-stage-item', {
        autoAlpha: 0,
        y: 12,
        duration: 0.32,
        stagger: 0.04,
        ease: 'power2.out',
        clearProps: 'transform,opacity,visibility',
      });
    },
    { scope: badgesScopeRef, dependencies: [activeTab, ui3dLevel] }
  );

  // GSAP crisp reveal for 3D Collector Loadout Showcase Theater Modal
  useGSAP(
    () => {
      if (!isLoadoutShowcaseOpen) return;
      if (
        ui3dLevel === 'off' ||
        isReducedMotionActive() ||
        document.documentElement.getAttribute('data-exam-focus') === 'true'
      ) {
        return;
      }
      gsap.from('.loadout3d-champion-card', {
        autoAlpha: 0,
        y: 18,
        scale: 0.96,
        duration: 0.36,
        ease: 'power3.out',
        clearProps: 'transform,opacity,visibility',
      });
      gsap.from('.loadout3d-slot-row', {
        autoAlpha: 0,
        x: 12,
        duration: 0.28,
        stagger: 0.045,
        delay: 0.06,
        ease: 'power2.out',
        clearProps: 'transform,opacity,visibility',
      });
    },
    { scope: showcaseScopeRef, dependencies: [isLoadoutShowcaseOpen, ui3dLevel] }
  );

  const canAffordSingle = gachaCurrency === 'tickets'
    ? cosmetics.tickets >= 1
    : myPoints >= cosmetics.config.singlePullPoints;
  const canAffordTen = gachaCurrency === 'tickets'
    ? cosmetics.tickets >= 10
    : myPoints >= cosmetics.config.tenPullPoints;

  return (
    <div ref={badgesScopeRef} style={{ flex: 1, padding: '24px 32px', overflowY: 'auto' }}>
      <style>{`
        /* Living 3D Featured Relic Carousel Banner */
        .badges-relic-banner {
          position: relative;
          overflow: hidden;
          border-radius: 16px;
          padding: 18px 20px;
          transition: border-color 280ms ease, box-shadow 280ms ease;
        }
        .badges-relic-aurora {
          position: absolute;
          inset: -65%;
          background: conic-gradient(
            from 0deg,
            transparent 0deg,
            var(--relic-glow) 35deg,
            transparent 80deg,
            var(--relic-glow) 155deg,
            transparent 215deg,
            var(--relic-glow) 285deg,
            transparent 360deg
          );
          opacity: 0.32;
          filter: blur(22px);
          pointer-events: none;
          animation: badges-relic-spin 16s linear infinite;
        }
        @keyframes badges-relic-spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .badges-relic-stage-emblem {
          --rx: 0deg;
          --ry: 0deg;
          --mx: 50%;
          --my: 50%;
          position: relative;
          transform: perspective(800px) rotateX(var(--rx)) rotateY(var(--ry));
          transition: transform 150ms cubic-bezier(0.16, 1, 0.3, 1);
          will-change: transform;
        }
        .badges-showcase-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 0.76rem;
          font-weight: 600;
          padding: 5px 12px;
          border-radius: 999px;
          border: 1.5px solid rgba(255, 255, 255, 0.28);
          background: linear-gradient(125deg, #4f46e5 0%, #c026d3 52%, #ef4444 100%);
          color: #ffffff;
          cursor: pointer;
          box-shadow: 0 6px 20px rgba(192, 38, 211, 0.38);
          transition: transform 150ms ease-out, box-shadow 160ms ease, filter 160ms ease;
          -webkit-tap-highlight-color: transparent;
        }
        .badges-showcase-btn:not(:disabled):active,
        .badges-pressable:not(:disabled):active {
          transform: scale(0.96);
          transition: transform 150ms ease-out;
        }
        .badges-cosmetic-card {
          transition: transform 180ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 180ms ease, border-color 180ms ease;
        }
        @media (hover: hover) {
          .badges-showcase-btn:hover {
            transform: translateY(-1px);
            box-shadow: 0 10px 26px rgba(239, 68, 68, 0.45);
            filter: brightness(1.08);
          }
          :root:not([data-ui-3d="off"]):not([data-exam-focus="true"]) .badges-cosmetic-card:hover {
            transform: translateY(-3px);
            box-shadow: var(--shadow-md);
          }
          .loadout3d-champion-card:hover .loadout3d-holo-glare {
            opacity: 1;
          }
        }
        /* 3D Collector Loadout Showcase Theater Modal */
        .loadout3d-backdrop {
          position: fixed;
          inset: 0;
          z-index: 1380;
          background: radial-gradient(circle at 50% 42%, rgba(15, 23, 42, 0.88) 0%, rgba(3, 5, 12, 0.96) 100%);
          backdrop-filter: none;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
          animation: loadout3d-fade 180ms ease-out;
        }
        @keyframes loadout3d-fade {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .loadout3d-rays {
          position: fixed;
          left: 50%;
          top: 50%;
          width: 145vmax;
          height: 145vmax;
          margin-left: -72.5vmax;
          margin-top: -72.5vmax;
          pointer-events: none;
          z-index: 1381;
          background: conic-gradient(
            from 0deg,
            transparent 0deg,
            var(--stage-glow) 20deg,
            transparent 45deg,
            var(--stage-glow) 92deg,
            transparent 130deg,
            var(--stage-glow) 185deg,
            transparent 225deg,
            var(--stage-glow) 280deg,
            transparent 320deg,
            var(--stage-glow) 348deg,
            transparent 360deg
          );
          opacity: 0.34;
          filter: blur(12px);
          animation: badges-relic-spin 22s linear infinite;
        }
        .loadout3d-panel {
          position: relative;
          z-index: 1385;
          width: 100%;
          max-width: 920px;
          max-height: 92vh;
          border-radius: 22px;
          background: var(--bg-surface);
          border: 1.5px solid var(--border-medium);
          box-shadow: 0 36px 84px rgba(0, 0, 0, 0.68);
          display: flex;
          flex-direction: column;
          overflow: hidden;
          color: var(--text-main);
        }
        .loadout3d-champion-card {
          --rx: 0deg;
          --ry: 0deg;
          --mx: 50%;
          --my: 50%;
          position: relative;
          transform: perspective(960px) rotateX(var(--rx)) rotateY(var(--ry));
          transition: transform 150ms cubic-bezier(0.16, 1, 0.3, 1);
          will-change: transform;
          border-radius: 20px;
          overflow: hidden;
        }
        .loadout3d-holo-glare {
          position: absolute;
          inset: 0;
          border-radius: inherit;
          pointer-events: none;
          opacity: 0;
          background:
            radial-gradient(circle at var(--mx) var(--my), rgba(255, 255, 255, 0.28) 0%, rgba(255, 255, 255, 0) 56%),
            linear-gradient(
              125deg,
              transparent 16%,
              rgba(244, 114, 182, 0.2) 32%,
              rgba(96, 165, 250, 0.22) 48%,
              rgba(52, 211, 153, 0.2) 64%,
              rgba(251, 191, 36, 0.2) 78%,
              transparent 92%
            );
          mix-blend-mode: screen;
          transition: opacity 180ms ease;
          z-index: 4;
        }
        /* Strict 3D / Reduced Motion Guards */
        :root[data-ui-3d="off"] .badges-relic-aurora,
        :root[data-reduced-motion="true"] .badges-relic-aurora,
        :root[data-ui-3d="off"] .loadout3d-rays,
        :root[data-reduced-motion="true"] .loadout3d-rays,
        :root[data-ui-3d="off"] .loadout3d-holo-glare,
        :root[data-reduced-motion="true"] .loadout3d-holo-glare {
          display: none !important;
        }
        :root[data-ui-3d="off"] .badges-relic-stage-emblem,
        :root[data-reduced-motion="true"] .badges-relic-stage-emblem,
        :root[data-ui-3d="off"] .loadout3d-champion-card,
        :root[data-reduced-motion="true"] .loadout3d-champion-card {
          animation: none !important;
          transition: none !important;
          transform: none !important;
        }
        @media (prefers-reduced-motion: reduce) {
          .badges-relic-aurora,
          .loadout3d-rays,
          .loadout3d-holo-glare {
            display: none !important;
          }
          .badges-relic-stage-emblem,
          .loadout3d-champion-card,
          .badges-showcase-btn {
            animation: none !important;
            transition: none !important;
            transform: none !important;
          }
        }
      `}</style>
      {/* Toast Notification */}
      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 1500,
            padding: '10px 16px',
            borderRadius: 'var(--radius-md)',
            background: toast.type === 'success' ? 'var(--status-ac-bg)' : 'var(--status-wa-bg)',
            border: `1px solid ${toast.type === 'success' ? 'var(--status-ac-border)' : 'var(--status-wa-border)'}`,
            color: toast.type === 'success' ? 'var(--status-ac-text)' : 'var(--status-wa-text)',
            fontSize: '0.84rem',
            fontWeight: 600,
            boxShadow: 'var(--shadow-md)',
            backdropFilter: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          {toast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* ── TOP PLAYER COSMETICS STRIP ── */}
      <ProfileAuraWrapper
        auraId={cosmetics.equipped.profile_aura}
        className="glass-card"
        style={{
          padding: '20px 24px',
          marginBottom: '20px',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-medium)',
          borderRadius: 'var(--radius-lg)'
        }}
      >
        <div
          data-testid="badges-player-cosmetics-strip"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '18px' }}
        >
          {/* Left: Student Avatar + Codeforces Nameplate + Đổi Avatar */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
            <UserAvatar3D
              avatarUrl={effectiveAvatarUrl}
              frameId={cosmetics.equipped.avatar_frame}
              name={displayName}
              serverUrl={serverUrl}
              size="md"
              onClick={openAvatarPicker}
              title="Bấm để đổi Avatar"
            />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <CodeforcesNameplate
                  name={displayName}
                  nameplateId={cosmetics.equipped.nameplate}
                  style={{ fontSize: '1.28rem', fontWeight: 600 }}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  data-testid="badges-change-avatar-btn"
                  onClick={openAvatarPicker}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.75rem', padding: '4px 10px', fontWeight: 600 }}
                >
                  <Camera size={13} /> Đổi Avatar
                </button>
                <button
                  type="button"
                  className="badges-showcase-btn"
                  data-testid="btn-loadout-showcase"
                  onClick={() => setIsLoadoutShowcaseOpen(true)}
                  title="Mở Sân Khấu 3D xem toàn bộ Combo trang bị & kích nổ hiệu ứng AC hiện tại"
                >
                  🎬 Trình Diễn Combo 3D
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  data-testid="btn-badges-open-vfx-studio"
                  onClick={() => openVfxStudioModal()}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.75rem', padding: '4px 10px', fontWeight: 600 }}
                  title="Mở VFX & Custom Studio cá nhân (Phủ kín màn hình, Viền 4 góc, Vệt chuột, Power Mode)"
                >
                  <Sparkles size={13} /> Mở VFX Studio
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  data-testid="btn-badges-reduced-motion"
                  aria-pressed={reducedMotion}
                  onClick={toggleReducedMotion}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    fontSize: '0.75rem',
                    padding: '4px 10px',
                    fontWeight: 600,
                    background: reducedMotion ? 'var(--ccj-primary-container, var(--primary))' : 'transparent',
                    color: reducedMotion ? 'var(--ccj-on-primary-container, #ffffff)' : 'var(--ccj-on-surface-variant, var(--text-secondary))',
                    borderColor: reducedMotion ? 'var(--ccj-primary-container, var(--primary))' : 'var(--ccj-outline-variant, var(--border-medium))',
                  }}
                  title="Bật/tắt chế độ giảm chuyển động cho hiệu ứng 3D và Gacha"
                >
                  {reducedMotion ? '✓ Giảm chuyển động: Bật' : 'Giảm chuyển động'}
                </button>
              </div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', margin: '4px 0 0 0' }}>
                Sưu tập huy hiệu, quay Gacha Codeforces 8 bậc (Newbie → LGM) & trang bị hiệu ứng 3D nổi bật trên toàn hệ thống!
              </p>
            </div>
          </div>

          {/* Right: Live Balances (Điểm thưởng · Vé Quay Gacha · Mảnh Rating · Huy hiệu) */}
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{
              background: 'var(--status-tle-bg)',
              border: '1px solid var(--status-tle-border)',
              borderRadius: 'var(--radius-md)',
              padding: '9px 14px',
              textAlign: 'center',
              minWidth: '100px'
            }}>
              <div style={{ fontSize: '0.67rem', color: 'var(--status-tle-text)', fontWeight: 600, letterSpacing: '0em' }}>ĐIỂM THƯỞNG</div>
              <div className="tabular-nums" style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--medal-gold-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', fontVariantNumeric: 'tabular-nums' }}>
                <Star size={16} fill="currentColor" /> {myPoints}
              </div>
            </div>

            <div style={{
              background: 'var(--status-re-bg)',
              border: '1px solid var(--status-re-border)',
              borderRadius: 'var(--radius-md)',
              padding: '9px 14px',
              textAlign: 'center',
              minWidth: '100px'
            }}>
              <div style={{ fontSize: '0.67rem', color: 'var(--accent-purple)', fontWeight: 600, letterSpacing: '0em' }}>VÉ QUAY GACHA</div>
              <div data-testid="badges-ticket-balance" className="tabular-nums" style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--accent-purple)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', fontVariantNumeric: 'tabular-nums' }}>
                <Ticket size={16} /> {cosmetics.tickets}
              </div>
            </div>

            <div style={{
              background: 'var(--primary-subtle)',
              border: '1px solid var(--ccj-outline-variant, var(--border-medium))',
              borderRadius: 'var(--radius-md)',
              padding: '9px 14px',
              textAlign: 'center',
              minWidth: '100px'
            }}>
              <div style={{ fontSize: '0.67rem', color: 'var(--ccj-secondary, var(--accent-cyan))', fontWeight: 600, letterSpacing: '0em' }}>MẢNH RATING</div>
              <div data-testid="badges-shard-balance" className="tabular-nums" style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--ccj-secondary, var(--accent-cyan))', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', fontVariantNumeric: 'tabular-nums' }}>
                <Gem size={16} /> {cosmetics.shards}
              </div>
            </div>

            <div style={{
              background: 'var(--ccj-surface-high, var(--bg-surface-elevated))',
              border: '1px solid var(--ccj-outline-variant, var(--border-subtle))',
              borderRadius: 'var(--radius-md)',
              padding: '9px 14px',
              textAlign: 'center',
              minWidth: '92px'
            }}>
              <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0em' }}>CHUỖI</div>
              <div className="tabular-nums" style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--tone-orange-text, var(--accent-amber))', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '3px', fontVariantNumeric: 'tabular-nums' }}>
                <Flame size={16} /> {user?.streak || 0}d
              </div>
            </div>
          </div>
        </div>
      </ProfileAuraWrapper>

      {/* ── 4 CLEAN SUB-TABS ── */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border-subtle)', marginBottom: '20px', flexWrap: 'wrap' }}>
        <button
          type="button"
          data-testid="badges-tab-achievements"
          className={`btn ${activeTab === 'achievements' ? 'btn-primary' : 'btn-outline'}`}
          style={{ borderRadius: '8px 8px 0 0', borderBottom: 'none', padding: '10px 16px', display: 'inline-flex', alignItems: 'center', gap: '7px', fontWeight: 600 }}
          onClick={() => setActiveTab('achievements')}
        >
          <Trophy size={15} /> Huy Hiệu & Đổi Vé ({unlockedIds.size}/{achievements.length})
          {cosmetics.unclaimedBadgeCount > 0 && (
            <span style={{ fontSize: '0.68rem', fontWeight: 600, padding: '1px 6px', borderRadius: '999px', background: 'var(--accent-amber)', color: '#111827' }}>
              +{cosmetics.unclaimedBadgeCount}
            </span>
          )}
        </button>

        <button
          type="button"
          data-testid="badges-tab-quests"
          className={`btn ${activeTab === 'quests' ? 'btn-primary' : 'btn-outline'}`}
          style={{ borderRadius: '8px 8px 0 0', borderBottom: 'none', padding: '10px 16px', display: 'inline-flex', alignItems: 'center', gap: '7px', fontWeight: 600 }}
          onClick={() => setActiveTab('quests')}
        >
          <Flame size={15} /> Nhiệm Vụ & Cày Điểm
          {questsState && questsState.claimableCount > 0 && (
            <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '1px 6px', borderRadius: '999px', background: 'var(--accent-emerald)', color: '#052e16' }}>
              +{questsState.claimableCount}
            </span>
          )}
        </button>

        <button
          type="button"
          data-testid="badges-tab-gacha"
          className={`btn ${activeTab === 'gacha' ? 'btn-primary' : 'btn-outline'}`}
          style={{ borderRadius: '8px 8px 0 0', borderBottom: 'none', padding: '10px 16px', display: 'inline-flex', alignItems: 'center', gap: '7px', fontWeight: 600 }}
          onClick={() => setActiveTab('gacha')}
        >
          <Ticket size={15} /> Gacha Codeforces (8 Bậc)
        </button>

        <button
          type="button"
          data-testid="badges-tab-effects"
          className={`btn ${activeTab === 'effects' ? 'btn-primary' : 'btn-outline'}`}
          style={{ borderRadius: '8px 8px 0 0', borderBottom: 'none', padding: '10px 16px', display: 'inline-flex', alignItems: 'center', gap: '7px', fontWeight: 600 }}
          onClick={() => setActiveTab('effects')}
        >
          <Sparkles size={15} /> Cửa Hàng & Tủ Đồ Effects ({ownedSet.size}/{catalogItems.length})
        </button>

        <button
          type="button"
          data-testid="badges-tab-rewards"
          className={`btn ${activeTab === 'rewards' ? 'btn-primary' : 'btn-outline'}`}
          style={{ borderRadius: '8px 8px 0 0', borderBottom: 'none', padding: '10px 16px', display: 'inline-flex', alignItems: 'center', gap: '7px', fontWeight: 600, whiteSpace: 'nowrap' }}
          onClick={() => setActiveTab('rewards')}
        >
          <Gift size={15} style={{ flexShrink: 0 }} />
          <span>Đổi Quà Hiện Vật ({rewards.filter(r => r.isActive).length})</span>
        </button>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════
          TAB 1: HUY HIỆU & ĐỔI VÉ (3D 180° Medals + Badge -> Gacha Ticket Claim)
          ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'achievements' && (
        <div>
          {/* Badge -> Gacha Ticket Claim Banner */}
          <div
            className="glass-card"
            data-testid="badge-ticket-claim-banner"
            style={{
              padding: '14px 20px',
              marginBottom: '18px',
              background: cosmetics.unclaimedBadgeCount > 0 ? 'var(--status-re-bg)' : 'var(--bg-surface)',
              border: `1.5px solid ${cosmetics.unclaimedBadgeCount > 0 ? 'var(--status-re-border)' : 'var(--border-subtle)'}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                background: 'var(--primary-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--accent-purple)'
              }}>
                <Ticket size={20} />
              </div>
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.94rem', color: 'var(--text-main)' }}>
                  {cosmetics.unclaimedBadgeCount > 0
                    ? `Bạn có ${cosmetics.unclaimedBadgeCount} huy hiệu mới chưa đổi vé quay!`
                    : 'Đổi Huy Hiệu Thành Vé Quay Gacha Miễn Phí'}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  {cosmetics.unclaimedBadgeCount > 0
                    ? 'Mỗi huy hiệu mở khóa tặng ngay +1 Vé Quay Gacha Codeforces (8 Bậc).'
                    : 'Mỗi khi bạn đạt thành tựu mới, quay lại đây để nhận thêm Vé Quay Gacha miễn phí .'}
                </div>
              </div>
            </div>

            {cosmetics.unclaimedBadgeCount > 0 ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                data-testid="claim-badge-tickets-btn"
                disabled={claimingTickets}
                onClick={handleClaimBadgeTickets}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600, padding: '8px 16px' }}
              >
                <Ticket size={15} /> {claimingTickets ? 'Đang nhận...' : `Nhận +${cosmetics.unclaimedBadgeCount} Vé Quay Miễn Phí`}
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setActiveTab('gacha')}
                style={{ fontWeight: 600 }}
              >
                Tới Quay Gacha →
              </button>
            )}
          </div>

          {/* Filters Bar */}
          <div className="glass-card" style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '20px', padding: '12px 18px', flexWrap: 'wrap', background: 'var(--bg-surface)' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
              <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                className="input-field"
                placeholder="Tìm kiếm thành tựu"
                value={searchAch}
                onChange={e => setSearchAch(e.target.value)}
                style={{ paddingLeft: '36px', width: '100%' }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Filter size={15} style={{ color: 'var(--accent-cyan)', flexShrink: 0 }} />
              <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap' }}>Chủ đề:</span>
              <select
                className="input-field"
                value={categoryFilter}
                onChange={e => setCategoryFilter(e.target.value)}
                style={{ minWidth: '150px' }}
              >
                <option value="ALL">Tất cả chủ đề</option>
                <option value="BEGINNER">Người mới bắt đầu</option>
                <option value="PROBLEM_SOLVING">Giải bài tập</option>
                <option value="CONTEST">Kỳ thi & Olympic</option>
                <option value="STREAK">Chuỗi hoạt động</option>
                <option value="SPEED">Tốc độ & Tối ưu</option>
                <option value="ACCURACY">Độ chính xác</option>
                <option value="DEDICATION">Chăm chỉ</option>
                <option value="SPECIAL">Đặc biệt</option>
                <option value="MASTERY">Bậc thầy</option>
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap' }}>Trạng thái:</span>
              <select
                className="input-field"
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value as any)}
                style={{ minWidth: '140px' }}
              >
                <option value="ALL">Tất cả</option>
                <option value="UNLOCKED">Đã đạt được</option>
                <option value="LOCKED">Chưa mở khóa</option>
              </select>
            </div>

            <div style={{ marginLeft: 'auto', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Hiển thị <strong>{filteredAchievements.length}</strong> thành tựu
            </div>
          </div>

          {/* Achievements Grid (3D 180° Flippable Medals intact!) */}
          {loading ? (
            <div style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }}>
              <RefreshCw size={28} className="animate-spin" style={{ color: 'var(--primary)', marginBottom: '10px' }} />
              <div>Đang tải bảng thành tích...</div>
            </div>
          ) : filteredAchievements.length === 0 ? (
            <div className="glass-card" style={{ textAlign: 'center', padding: '50px', color: 'var(--text-muted)' }}>
              <Trophy size={36} style={{ opacity: 0.4, marginBottom: '10px' }} />
              <div>Không tìm thấy thành tựu nào phù hợp với bộ lọc.</div>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: '18px' }}>
              {filteredAchievements.map(ach => {
                const unlockRec = unlockedMap.get(ach.id);
                const isUnlocked = Boolean(unlockRec);
                const rarity = getRarityConfig(ach.rarity);
                const isFlipped = flippedIds.has(ach.id);
                const unlockDateStr = (unlockRec as any)?.unlockedAt || (unlockRec as any)?.earnedAt || (unlockRec as any)?.createdAt;
                const formattedDate = unlockDateStr
                  ? new Date(unlockDateStr).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
                  : null;

                return (
                  <div
                    key={ach.id}
                    className={`badge-medal3d-scene ${isFlipped ? 'is-flipped' : ''}`}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isFlipped}
                    title="Bấm để lật mặt sau huy hiệu 3D"
                    data-testid={`badge-medal-3d-${ach.code || ach.id}`}
                    onClick={() => toggleFlipMedal(ach.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleFlipMedal(ach.id);
                      }
                    }}
                  >
                    <div className="badge-medal3d-inner">
                      <div
                        className="glass-card badge-medal3d-face"
                        style={{
                          background: isUnlocked ? rarity.bg : 'var(--bg-surface)',
                          borderColor: isUnlocked ? rarity.border : 'var(--border-subtle)',
                          opacity: isUnlocked ? 1 : 0.75,
                        }}
                      >
                        <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
                          <div
                            className="badge-medal3d-coin"
                            style={{
                              background: isUnlocked
                                ? `radial-gradient(circle at 30% 25%, #ffffff 0%, ${rarity.bg} 45%, var(--bg-surface-elevated) 100%)`
                                : 'var(--bg-surface-elevated)',
                              border: `3px solid ${isUnlocked ? rarity.border : 'var(--border-medium)'}`,
                              flexShrink: 0,
                            }}
                          >
                            {ach.icon || '🏆'}
                          </div>

                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px', gap: '6px' }}>
                              <span className="badge" style={{ background: rarity.bg, color: rarity.color, border: `1px solid ${rarity.border}`, fontSize: '0.68rem', fontWeight: 600 }}>
                                {rarity.label}
                              </span>
                              <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--medal-gold-text)' }}>
                                +{ach.points}đ
                              </span>
                            </div>

                            <h4 style={{ fontSize: '0.96rem', margin: '2px 0 4px 0', color: isUnlocked ? 'var(--text-main)' : 'var(--text-secondary)' }}>
                              {ach.name}
                            </h4>
                            <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.4 }}>
                              {ach.description}
                            </p>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.73rem', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
                          {isUnlocked ? (
                            <span style={{ color: 'var(--status-ac-text)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <CheckCircle2 size={13} /> Đã hoàn thành
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Lock size={12} /> Chưa mở khóa
                            </span>
                          )}
                          <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>↻ Lật xem chi tiết</span>
                        </div>
                      </div>

                      <div className="glass-card badge-medal3d-face badge-medal3d-back" style={{ borderColor: isUnlocked ? rarity.border : 'var(--border-medium)' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                            <span style={{ fontSize: '0.72rem', fontWeight: 600, letterSpacing: '0em', textTransform: 'none', color: rarity.color }}>
                              HỒ SƠ HUY HIỆU 3D
                            </span>
                            <span style={{ fontSize: '0.72rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                              #{ach.code}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '10px' }}>
                            {ach.icon || '🏆'} {ach.name}
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '0.76rem' }}>
                            <div style={{ padding: '7px 9px', borderRadius: '8px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
                              <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)' }}>ĐỘ HIẾM</div>
                              <div style={{ fontWeight: 600, color: rarity.color }}>{rarity.label}</div>
                            </div>
                            <div style={{ padding: '7px 9px', borderRadius: '8px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
                              <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)' }}>ĐIỂM THƯỞNG</div>
                              <div style={{ fontWeight: 600, color: 'var(--medal-gold-text)' }}>+{ach.points} điểm</div>
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.74rem', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                          <span style={{ color: isUnlocked ? 'var(--status-ac-text)' : 'var(--text-muted)', fontWeight: 600 }}>
                            {isUnlocked ? `Mở khóa: ${formattedDate || 'Đã đạt thành tựu'}` : 'Tiếp tục luyện tập để mở khóa'}
                          </span>
                          <span style={{ color: 'var(--primary-light)', fontWeight: 600 }}>↻ Mặt trước</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          TAB 1B: NHIỆM VỤ CÀY ĐIỂM, MỐC AC & ĐỔI SHARD -> VÉ GACHA
          ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'quests' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }} data-testid="quests-grind-panel">
          {/* 1. Nhiệm vụ Ngày & Tuần */}
          <div className="glass-card" style={{ padding: '18px 20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '14px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Flame size={18} color="var(--accent-amber)" /> Nhiệm Vụ Ngày & Tuần
                </h3>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                  Cày bài AC đều mỗi ngày & mỗi tuần để nhận thêm điểm đổi hiệu ứng và Vé Gacha (tự động reset theo ngày/tuần).
                </div>
              </div>
              {questsState && (
                <span style={{ fontSize: '0.75rem', fontWeight: 600, padding: '4px 10px', borderRadius: '999px', background: 'var(--bg-surface-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                  Ngày {questsState.todayKey} · Tuần {questsState.weekKey}
                </span>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '12px' }}>
              {(questsState?.quests || []).map(q => {
                const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
                return (
                  <div
                    key={q.id}
                    data-testid={`quest-card-${q.id}`}
                    style={{
                      padding: '14px 15px',
                      borderRadius: '12px',
                      background: 'var(--bg-surface-elevated)',
                      border: q.claimable ? '1px solid var(--accent-emerald)' : '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                      <div>
                        <span
                          style={{
                            fontSize: '0.66rem',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.04em',
                            padding: '2px 7px',
                            borderRadius: '999px',
                            background: q.cadence === 'daily' ? 'rgba(59,130,246,0.16)' : 'rgba(168,85,247,0.16)',
                            color: q.cadence === 'daily' ? '#60a5fa' : '#c084fc',
                          }}
                        >
                          {q.cadence === 'daily' ? 'Hằng ngày' : 'Hằng tuần'}
                        </span>
                        <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-main)', marginTop: '6px' }}>{q.title}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>{q.description}</div>
                      </div>
                    </div>

                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '5px' }}>
                        <span>Tiến độ</span>
                        <strong style={{ color: 'var(--text-main)' }}>{q.progress}/{q.target}</strong>
                      </div>
                      <div style={{ height: '7px', borderRadius: '999px', background: 'rgba(148,163,184,0.18)', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${pct}%`,
                            height: '100%',
                            borderRadius: '999px',
                            background: q.claimed ? 'var(--accent-emerald)' : 'var(--primary)',
                            transition: 'width 0.25s ease',
                          }}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginTop: 'auto' }}>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', fontSize: '0.75rem', fontWeight: 700 }}>
                        {q.rewardPoints > 0 && (
                          <span style={{ padding: '3px 8px', borderRadius: '6px', background: 'rgba(245,158,11,0.14)', color: 'var(--accent-amber)' }}>
                            +{q.rewardPoints} điểm
                          </span>
                        )}
                        {q.rewardTickets > 0 && (
                          <span style={{ padding: '3px 8px', borderRadius: '6px', background: 'rgba(16,185,129,0.14)', color: 'var(--accent-emerald)' }}>
                            +{q.rewardTickets} Vé
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        data-testid={`claim-quest-${q.id}`}
                        className={`btn btn-sm ${q.claimable ? 'btn-primary' : 'btn-outline'}`}
                        disabled={!q.claimable || claimingQuestId === q.id}
                        onClick={() => handleClaimQuest(q.id)}
                        style={{ minWidth: '100px' }}
                      >
                        {q.claimed ? 'Đã nhận' : claimingQuestId === q.id ? 'Đang nhận...' : q.claimable ? 'Nhận thưởng' : 'Chưa đủ'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. Mốc Thưởng AC (Milestones) & Đổi Shard dư -> Vé Gacha */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
            {/* Mốc Thưởng AC */}
            <div className="glass-card" style={{ padding: '18px 20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Trophy size={17} color="var(--accent-amber)" /> Mốc Thưởng Số Bài AC
                  </h3>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                    Tổng số bài AC khác nhau hiện tại: <strong style={{ color: 'var(--text-main)' }}>{questsState?.totalAcProblems ?? 0} bài</strong>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                {(questsState?.milestones || []).map(m => {
                  const pct = Math.min(100, Math.round((m.progress / Math.max(1, m.target)) * 100));
                  return (
                    <div
                      key={m.id}
                      data-testid={`milestone-card-${m.id}`}
                      style={{
                        padding: '11px 13px',
                        borderRadius: '10px',
                        background: 'var(--bg-surface-elevated)',
                        border: m.claimable ? '1px solid var(--accent-emerald)' : '1px solid var(--border-subtle)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-main)' }}>{m.title}</span>
                          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                            {m.progress}/{m.target} · +{m.rewardPoints}đ · +{m.rewardTickets} Vé
                          </span>
                        </div>
                        <div style={{ height: '6px', borderRadius: '999px', background: 'rgba(148,163,184,0.18)', overflow: 'hidden', marginTop: '6px' }}>
                          <div style={{ width: `${pct}%`, height: '100%', borderRadius: '999px', background: m.claimed ? 'var(--accent-emerald)' : 'var(--accent-amber)' }} />
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid={`claim-quest-${m.id}`}
                        className={`btn btn-sm ${m.claimable ? 'btn-primary' : 'btn-outline'}`}
                        disabled={!m.claimable || claimingQuestId === m.id}
                        onClick={() => handleClaimQuest(m.id)}
                        style={{ flexShrink: 0, minWidth: '88px' }}
                      >
                        {m.claimed ? 'Đã nhận' : claimingQuestId === m.id ? '...' : m.claimable ? 'Nhận mốc' : 'Khóa'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Đổi Shard dư -> Vé Gacha */}
            <div className="glass-card" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '14px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Ticket size={17} color="var(--accent-emerald)" /> Đổi Mảnh Tinh Hoa → Vé Quay
                </h3>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '4px', lineHeight: 1.5 }}>
                  Mảnh Tinh Hoa (Shard) tích từ vật phẩm trùng lặp trong Gacha có thể đổi ngược thành Vé Quay để tiếp tục săn hiệu ứng bậc cao.
                </div>

                <div
                  style={{
                    marginTop: '14px',
                    padding: '14px',
                    borderRadius: '12px',
                    background: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-subtle)',
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '10px',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>Shard hiện có</div>
                    <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '2px' }}>
                      {cosmetics.shards.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>Tỷ giá quy đổi</div>
                    <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--accent-emerald)', marginTop: '4px' }}>
                      {questsState?.shardToTicketRate ?? 100} Shard = 1 Vé
                    </div>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  data-testid="exchange-shards-1-btn"
                  className="btn btn-primary"
                  disabled={exchangingShards || cosmetics.shards < (questsState?.shardToTicketRate ?? 100)}
                  onClick={() => handleExchangeShards(1)}
                  style={{ flex: 1 }}
                >
                  {exchangingShards ? 'Đang đổi...' : `Đổi 1 Vé (${questsState?.shardToTicketRate ?? 100} Shard)`}
                </button>
                <button
                  type="button"
                  data-testid="exchange-shards-5-btn"
                  className="btn btn-outline"
                  disabled={exchangingShards || cosmetics.shards < (questsState?.shardToTicketRate ?? 100) * 5}
                  onClick={() => handleExchangeShards(5)}
                  style={{ flex: 1 }}
                >
                  Đổi 5 Vé ({(questsState?.shardToTicketRate ?? 100) * 5} Shard)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          TAB 2: GACHA CODEFORCES (8 BẬC)
          ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'gacha' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }} data-testid="gacha-codeforces-tab">
          {!cosmetics.config.gachaEnabled && (
            <div className="glass-card" style={{ padding: '16px 20px', background: 'var(--status-wa-bg)', border: '1px solid var(--status-wa-border)', color: 'var(--status-wa-text)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '10px' }}>
              <AlertTriangle size={18} />
              <span>Quản trị viên hiện đang tạm khóa vòng quay Gacha toàn trường. Bạn vẫn có thể sử dụng Cửa Hàng Mảnh Rating và Tủ Đồ Effects!</span>
            </div>
          )}

          {/* 8-Tier Codeforces Drop Rate Strip */}
          <div className="glass-panel badges-tab-stage-item" style={{ padding: '18px 20px', background: 'var(--bg-surface)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-medium)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 600, color: 'var(--text-main)' }}>
                  Tỷ Lệ Rơi 8 Bậc Codeforces Rating ({catalogItems.length} Vật Phẩm Đa Sắc)
                </h3>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  Độ hiếm (Rarity) đại diện cho độ đặc sắc & tầng hiệu ứng 3D — mỗi bậc có nhiều phong cách & bảng màu nghệ thuật riêng! Quay x10 chắc chắn nhận ≥ Expert (1600+).
                </div>
              </div>
              <span style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                Tổng lượt đã quay: <strong style={{ color: 'var(--text-main)' }}>{cosmetics.totalPulls}</strong>
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '8px' }}>
              {CODEFORCES_RARITIES.map(r => {
                const isLgm = r.id === 'legendary_grandmaster';
                return (
                  <div
                    key={r.id}
                    style={{
                      padding: '9px 10px',
                      borderRadius: '10px',
                      border: `1.5px solid ${isLgm ? '#ef4444' : `${r.color}88`}`,
                      background: isLgm
                        ? 'linear-gradient(135deg, #111114 0%, #3b0a0e 100%)'
                        : `${r.color}16`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '2px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                      <span style={{ fontSize: '0.74rem', fontWeight: 600, color: isLgm ? '#ffffff' : r.color }}>
                        {isLgm ? (
                          <span>
                            <span style={{ color: '#ffffff', background: '#000000', padding: '0 3px', borderRadius: '3px', marginRight: '1px' }}>L</span>
                            <span style={{ color: '#ef4444' }}>GM</span>
                          </span>
                        ) : r.shortLabel}
                      </span>
                      <span style={{ fontSize: '0.76rem', fontWeight: 600, fontFamily: 'var(--font-mono)', color: isLgm ? '#fca5a5' : 'var(--text-main)' }}>
                        {r.dropPercent}%
                      </span>
                    </div>
                    <div style={{ fontSize: '0.68rem', color: isLgm ? '#e5e7eb' : 'var(--text-secondary)', fontWeight: 600 }}>
                      {r.ratingRange} • +{r.dupShards} Mảnh
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Main Gacha Banner + Pity Bars + Roll Controls */}
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(290px, 0.9fr)', gap: '18px', alignItems: 'stretch' }}>
            {/* Left: Interactive Gacha Machine & Roll Buttons */}
            <div
              className="glass-panel"
              style={{
                padding: '22px 24px',
                background: 'var(--bg-surface)',
                borderRadius: 'var(--radius-lg)',
                border: '1.5px solid var(--border-medium)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '18px'
              }}
            >
              {/* Living 3D Rotating Featured Relic Carousel Banner (LGM / GM / Master) */}
              <div
                className="badges-relic-banner"
                data-testid="gacha-featured-relic-banner"
                data-relic-id={activeRelic.id}
                onMouseEnter={() => setIsRelicHoverPaused(true)}
                onMouseLeave={() => setIsRelicHoverPaused(false)}
                style={{
                  background: activeRelic.bgGradient,
                  border: `1.5px solid ${activeRelic.borderColor}`,
                  boxShadow: `0 16px 36px ${activeRelic.glow}38, inset 0 1px 0 rgba(255, 255, 255, 0.14)`,
                  ['--relic-glow' as string]: activeRelic.glow,
                }}
              >
                <div className="badges-relic-aurora" aria-hidden="true" />

                {/* Top Carousel Controls: Tier Switcher Pills + Prev/Next */}
                <div
                  style={{
                    position: 'relative',
                    zIndex: 2,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '8px',
                    marginBottom: '14px',
                  }}
                >
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    {FEATURED_RELIC_SPOTLIGHTS.map((relic, idx) => {
                      const active = idx === featuredRelicIdx;
                      return (
                        <button
                          key={relic.id}
                          type="button"
                          data-testid={`relic-tab-${relic.id}`}
                          onClick={() => setFeaturedRelicIdx(idx)}
                          style={{
                            padding: '4px 10px',
                            borderRadius: '999px',
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            border: `1.5px solid ${active ? relic.accent : 'rgba(255,255,255,0.22)'}`,
                            background: active ? `${relic.accent}38` : 'rgba(15, 23, 42, 0.55)',
                            color: active ? '#ffffff' : '#cbd5e1',
                            boxShadow: active ? `0 0 14px ${relic.glow}` : 'none',
                            transition: 'background-color 120ms ease-out, border-color 120ms ease-out, color 120ms ease-out, opacity 120ms ease-out',
                          }}
                        >
                          {relic.tabLabel}
                        </button>
                      );
                    })}
                  </div>

                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <button
                      type="button"
                      aria-label="Bảo vật trước"
                      data-testid="relic-prev-btn"
                      onClick={() =>
                        setFeaturedRelicIdx(
                          prev => (prev - 1 + FEATURED_RELIC_SPOTLIGHTS.length) % FEATURED_RELIC_SPOTLIGHTS.length
                        )
                      }
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '8px',
                        border: '1px solid rgba(255,255,255,0.22)',
                        background: 'rgba(15, 23, 42, 0.55)',
                        color: '#ffffff',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <ChevronLeft size={15} />
                    </button>
                    <button
                      type="button"
                      aria-label="Bảo vật tiếp theo"
                      data-testid="relic-next-btn"
                      onClick={() =>
                        setFeaturedRelicIdx(prev => (prev + 1) % FEATURED_RELIC_SPOTLIGHTS.length)
                      }
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '8px',
                        border: '1px solid rgba(255,255,255,0.22)',
                        background: 'rgba(15, 23, 42, 0.55)',
                        color: '#ffffff',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <ChevronRight size={15} />
                    </button>
                  </div>
                </div>

                {/* Live Student Avatar + Codeforces Nameplate + 1-Click AC Preview */}
                <div
                  className="badges-relic-stage-emblem"
                  onMouseMove={handleShowcaseHoloMove}
                  onMouseLeave={handleShowcaseHoloLeave}
                  style={{
                    position: 'relative',
                    zIndex: 2,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '14px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: '1 1 300px' }}>
                    <ProfileAuraWrapper
                      auraId={activeRelic.auraId}
                      style={{
                        padding: '8px',
                        borderRadius: '50%',
                        background: 'rgba(9, 9, 14, 0.55)',
                        flexShrink: 0,
                      }}
                    >
                      <UserAvatar3D
                        avatarUrl={effectiveAvatarUrl || activeRelic.fallbackPreset}
                        frameId={activeRelic.frameId}
                        name={displayName}
                        serverUrl={serverUrl}
                        size="lg"
                      />
                    </ProfileAuraWrapper>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 600,
                          letterSpacing: '0em',
                          color:
                            activeRelic.id === 'gm_frost'
                              ? '#bae6fd'
                              : activeRelic.id === 'gm_solaris' || activeRelic.id === 'master_lotus'
                              ? '#fde68a'
                              : activeRelic.id === 'lgm_prism'
                              ? '#e9d5ff'
                              : '#fca5a5',
                          textTransform: 'none',
                        }}
                      >
                        {activeRelic.badgeText}
                      </div>
                      <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 10px',
                            borderRadius: '8px',
                            background: 'var(--bg-surface)',
                            border: `1px solid ${activeRelic.borderColor}`,
                          }}
                        >
                          <CodeforcesNameplate
                            name={displayName}
                            nameplateId={activeRelic.nameplateId}
                            style={{ fontSize: '1.12rem', fontWeight: 600 }}
                          />
                        </span>
                      </div>
                      <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#ffffff', marginTop: '5px' }}>
                        {activeRelic.headline}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: '#e5e7eb', marginTop: '2px', lineHeight: 1.4 }}>
                        {activeRelic.subtitle}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    data-testid="featured-relic-preview-btn"
                    onClick={() => previewAcEffect3D(activeRelic.acEffectId, activeRelic.acEffectName)}
                    style={{
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '8px 14px',
                      background: `linear-gradient(135deg, ${activeRelic.accent} 0%, #111827 125%)`,
                      border: `1.5px solid ${activeRelic.borderColor}`,
                      boxShadow: `0 8px 22px ${activeRelic.glow}66`,
                      color: '#ffffff',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <span>Xem Thử Hiệu Ứng</span>
                  </button>
                </div>
              </div>

              {/* Currency Toggle */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)' }}>
                  Chọn đơn vị quay:
                </span>
                <div style={{ display: 'inline-flex', padding: '3px', borderRadius: '8px', background: 'var(--bg-surface-elevated)', border: '1px solid var(--border-subtle)', gap: '4px' }}>
                  <button
                    type="button"
                    data-testid="gacha-currency-tickets"
                    onClick={() => setGachaCurrency('tickets')}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '6px',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      background: gachaCurrency === 'tickets' ? 'var(--primary)' : 'transparent',
                      color: gachaCurrency === 'tickets' ? '#fff' : 'var(--text-secondary)'
                    }}
                  >
                    <Ticket size={14} /> Dùng Vé Quay ({cosmetics.tickets})
                  </button>
                  <button
                    type="button"
                    data-testid="gacha-currency-points"
                    onClick={() => setGachaCurrency('points')}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '6px',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      background: gachaCurrency === 'points' ? 'var(--primary)' : 'transparent',
                      color: gachaCurrency === 'points' ? '#fff' : 'var(--text-secondary)'
                    }}
                  >
                    <Star size={14} /> Dùng Điểm ({myPoints}đ)
                  </button>
                </div>
              </div>

              {/* Tactile x1 & x10 Roll Buttons */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <button
                  type="button"
                  data-testid="gacha-roll-x1-btn"
                  className="btn btn-secondary"
                  disabled={!cosmetics.config.gachaEnabled || !canAffordSingle || rollingCount !== null}
                  onClick={() => handleRollGacha(1)}
                  style={{
                    padding: '14px 16px',
                    borderRadius: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '4px',
                    fontWeight: 600,
                    border: '1.5px solid var(--border-medium)'
                  }}
                >
                  <span style={{ fontSize: '1.02rem' }}>
                    {rollingCount === 1 ? 'Đang mở hộp...' : 'Quay x1'}
                  </span>
                  <span style={{ fontSize: '0.76rem', color: 'var(--accent-cyan)', fontWeight: 600 }}>
                    {gachaCurrency === 'tickets' ? '1 Vé Quay' : `${cosmetics.config.singlePullPoints} Điểm`}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="gacha-roll-x10-btn"
                  className="btn btn-primary"
                  disabled={!cosmetics.config.gachaEnabled || !canAffordTen || rollingCount !== null}
                  onClick={() => handleRollGacha(10)}
                  style={{
                    padding: '14px 16px',
                    borderRadius: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '4px',
                    fontWeight: 600,
                    boxShadow: 'none'
                  }}
                >
                  <span style={{ fontSize: '1.02rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Sparkles size={16} />
                    {rollingCount === 10 ? 'Đang mở 10 thẻ...' : 'Quay x10 (-10%)'}
                  </span>
                  <span style={{ fontSize: '0.76rem', opacity: 0.92, fontWeight: 600 }}>
                    {gachaCurrency === 'tickets' ? '10 Vé Quay' : `${cosmetics.config.tenPullPoints} Điểm`} • Chắc chắn ≥ Expert
                  </span>
                </button>
              </div>
            </div>

            {/* Right: 4 Transparent Pity Progress Bars */}
            <div
              className="glass-panel"
              data-testid="gacha-pity-panel"
              style={{
                padding: '20px 22px',
                background: 'var(--bg-surface)',
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--border-medium)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '12px'
              }}
            >
              <div>
                <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-main)' }}>
                  Thanh Bảo Hiểm Pity Minh Bạch
                </h4>
                <p style={{ margin: '3px 0 0', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  Tự động đảm bảo rơi bậc tương ứng khi đủ mốc — không lo xui kéo dài!
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {([
                  { key: 'cm', label: 'Candidate Master (1900+)', val: cosmetics.pity.cm, max: PITY_THRESHOLDS.cm, color: RARITY_BY_ID.candidate_master.color },
                  { key: 'master', label: 'Master (2100+)', val: cosmetics.pity.master, max: PITY_THRESHOLDS.master, color: RARITY_BY_ID.master.color },
                  { key: 'gm', label: 'Grandmaster (2400+)', val: cosmetics.pity.gm, max: PITY_THRESHOLDS.gm, color: RARITY_BY_ID.grandmaster.color },
                  { key: 'lgm', label: 'Legendary Grandmaster (3000+)', val: cosmetics.pity.lgm, max: PITY_THRESHOLDS.lgm, color: '#dc2626' },
                ] as const).map(p => {
                  const pct = Math.min(100, Math.round((p.val / p.max) * 100));
                  return (
                    <div key={p.key}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', marginBottom: '4px' }}>
                        <span style={{ fontWeight: 600, color: p.color }}>{p.label}</span>
                        <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--text-main)' }}>
                          {p.val} / {p.max}
                        </span>
                      </div>
                      <div style={{ height: '8px', borderRadius: '999px', background: 'var(--bg-surface-elevated)', border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${pct}%`, background: p.color, borderRadius: '999px', transition: 'width 260ms ease' }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', paddingTop: '6px', borderTop: '1px solid var(--border-subtle)' }}>
                Mẹo: Trùng vật phẩm nhận ngay <strong>+10 → +750 Mảnh Rating</strong> để đổi thẳng vật phẩm yêu thích (kể cả LGM) ở tab Cửa Hàng!
              </div>
            </div>
          </div>

          {/* Collapsible Recent Gacha History */}
          <div className="glass-card" style={{ padding: '14px 18px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
            <button
              type="button"
              onClick={() => setShowGachaHistory(prev => !prev)}
              style={{
                width: '100%',
                background: 'transparent',
                border: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer',
                color: 'var(--text-main)',
                fontWeight: 600,
                fontSize: '0.88rem',
                padding: 0
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <Clock size={16} color="var(--accent-cyan)" /> Lịch sử quay gần đây ({cosmetics.history.length})
              </span>
              {showGachaHistory ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {showGachaHistory && (
              <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
                {cosmetics.history.length === 0 ? (
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', textAlign: 'center', padding: '14px' }}>
                    Bạn chưa thực hiện lượt quay Gacha nào. Hãy thử vận may ngay .
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '260px', overflowY: 'auto', overscrollBehavior: 'contain' }}>
                    {cosmetics.history.slice(0, 20).map(h => {
                      const rMeta = RARITY_BY_ID[h.rarity] || RARITY_BY_ID.newbie;
                      return (
                        <div
                          key={h.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: '8px',
                            padding: '8px 12px',
                            borderRadius: '8px',
                            background: 'var(--bg-app)',
                            border: '1px solid var(--border-subtle)',
                            fontSize: '0.78rem'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{
                              fontSize: '0.68rem',
                              fontWeight: 600,
                              padding: '2px 7px',
                              borderRadius: '999px',
                              background: h.rarity === 'legendary_grandmaster' ? '#111114' : `${rMeta.color}22`,
                              color: h.rarity === 'legendary_grandmaster' ? '#ef4444' : rMeta.color,
                              border: `1px solid ${rMeta.color}`
                            }}>
                              {rMeta.shortLabel}
                            </span>
                            <strong style={{ color: 'var(--text-main)' }}>
                              {h.itemName || COSMETIC_ITEM_BY_ID[h.itemId]?.name || h.itemId}
                            </strong>
                            {h.isDuplicate ? (
                              <span style={{ color: 'var(--accent-cyan)', fontWeight: 600 }}>
                                (Trùng → +{h.shardsAwarded} Mảnh)
                              </span>
                            ) : (
                              <span style={{ color: 'var(--status-ac-text)', fontWeight: 600 }}>Mới</span>
                            )}
                          </div>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                            {h.createdAt ? new Date(h.createdAt).toLocaleString('vi-VN') : ''}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          TAB 3: CỬA HÀNG & TỦ ĐỒ EFFECTS (80 Multi-Palette Items Live Preview + Buy + Equip)
          ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'effects' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }} data-testid="effects-shop-tab">
          {/* Multi-Palette Rarity Philosophy Callout */}
          <div
            className="glass-card badges-tab-stage-item"
            data-testid="cosmetics-multipalette-callout"
            style={{
              padding: '12px 18px',
              background: 'var(--ccj-surface-container, var(--bg-surface))',
              border: '1.5px solid var(--border-medium)',
              borderRadius: 'var(--radius-md)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: '1 1 320px' }}>
              <Sparkles size={18} color="var(--accent-purple)" style={{ flexShrink: 0 }} />
              <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)', lineHeight: 1.4 }}>
                Độ hiếm (Rarity) đại diện cho độ đặc sắc & tầng hiệu ứng 3D — mỗi bậc có nhiều phong cách & bảng màu nghệ thuật riêng!
              </div>
            </div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', fontSize: '0.7rem', fontWeight: 600 }}>
              {[
                { label: 'Prism', colors: ['#a855f7', '#38bdf8', '#fde047'] },
                { label: 'Sakura', colors: ['#f43f5e', '#f9a8d4', '#fbbf24'] },
                { label: 'Frost', colors: ['#38bdf8', '#e2e8f0'] },
                { label: 'Lotus', colors: ['#10b981', '#fbbf24'] },
                { label: 'Synthwave', colors: ['#ec4899', '#06b6d4'] },
              ].map(sw => (
                <span
                  key={sw.label}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '3px 8px',
                    borderRadius: '999px',
                    background: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {sw.colors.map(c => (
                    <span key={c} style={{ width: '7px', height: '7px', borderRadius: '50%', background: c }} />
                  ))}
                  {sw.label}
                </span>
              ))}
            </div>
          </div>

          {/* Category + Search + Rarity + Owned Filters */}
          <div className="glass-card badges-tab-stage-item" style={{ padding: '14px 18px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {CATEGORY_TABS.map(cat => {
                  const catCount = cat.id === 'ALL'
                    ? catalogItems.length
                    : catalogItems.filter(i => i.category === cat.id).length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      className="badges-pressable"
                      onClick={() => setEffectCategoryFilter(cat.id)}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '999px',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        border: `1px solid ${effectCategoryFilter === cat.id ? 'var(--primary)' : 'var(--border-subtle)'}`,
                        background: effectCategoryFilter === cat.id ? 'var(--primary)' : 'var(--bg-surface-elevated)',
                        color: effectCategoryFilter === cat.id ? '#fff' : 'var(--text-secondary)'
                      }}
                    >
                      {cat.label} ({catCount})
                    </button>
                  );
                })}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', minWidth: '230px' }}>
                  <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    className="input-field"
                    data-testid="effects-search-input"
                    placeholder="Tìm tên, Prism, Sakura, Frost, Lotus"
                    value={effectSearchQuery}
                    onChange={e => setEffectSearchQuery(e.target.value)}
                    style={{ paddingLeft: '30px', fontSize: '0.78rem', width: '100%', paddingTop: '5px', paddingBottom: '5px' }}
                  />
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-main)', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                  <input
                    type="checkbox"
                    checked={ownedOnlyFilter}
                    onChange={e => setOwnedOnlyFilter(e.target.checked)}
                  />
                  Đã sở hữu ({ownedSet.size})
                </label>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
              <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>Bậc 3D Craftsmanship:</span>
              <button
                type="button"
                className="badges-pressable"
                onClick={() => setEffectRarityFilter('ALL')}
                style={{
                  padding: '3px 9px',
                  borderRadius: '6px',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: '1px solid var(--border-subtle)',
                  background: effectRarityFilter === 'ALL' ? 'var(--primary)' : 'var(--bg-surface-elevated)',
                  color: effectRarityFilter === 'ALL' ? '#fff' : 'var(--text-secondary)'
                }}
              >
                Tất cả 8 bậc ({filteredCosmeticItems.length}/{catalogItems.length})
              </button>
              {CODEFORCES_RARITIES.map(r => {
                const active = effectRarityFilter === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    className="badges-pressable"
                    data-testid={`effects-rarity-filter-${r.id}`}
                    onClick={() => setEffectRarityFilter(r.id)}
                    style={{
                      padding: '3px 9px',
                      borderRadius: '6px',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      border: `1.5px solid ${active ? r.color : 'var(--border-subtle)'}`,
                      background: active ? `${r.color}28` : 'var(--bg-surface-elevated)',
                      color: active ? r.color : 'var(--text-secondary)'
                    }}
                  >
                    {r.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 80 Multi-Palette Cosmetic Items Grid */}
          {filteredCosmeticItems.length === 0 ? (
            <div className="glass-card" style={{ textAlign: 'center', padding: '44px', color: 'var(--text-muted)' }}>
              Không tìm thấy vật phẩm nào khớp với bộ lọc hiện tại.
            </div>
          ) : (
            <div data-testid="effects-shop-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '16px' }}>
              {filteredCosmeticItems.map(item => {
                const rMeta = RARITY_BY_ID[item.rarity] || RARITY_BY_ID.newbie;
                const pal = item.palette || getCosmeticPalette(item.id);
                const isLgm = item.rarity === 'legendary_grandmaster';
                const isFreeDefault = isDefaultFreeItem(item.id) || DEFAULT_FREE_ITEM_IDS.includes(item.id);
                const isOwned = isFreeDefault || ownedSet.has(item.id);
                const isEquipped = cosmetics.equipped[item.category] === item.id;
                const isBusy = buyingItemId === item.id || equippingItemId === item.id;
                const accentHex = pal?.primary || rMeta.color;
                const secondaryHex = pal?.secondary || rMeta.color;
                const highlightHex = pal?.accent || accentHex;

                return (
                  <div
                    key={item.id}
                    data-testid={`cosmetic-card-${item.id}`}
                    data-palette-style={pal?.style || ''}
                    className="glass-card badges-cosmetic-card"
                    style={{
                      padding: '16px 18px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '12px',
                      background: isEquipped
                        ? `linear-gradient(145deg, ${accentHex}1f 0%, var(--bg-surface) 72%)`
                        : 'var(--bg-surface)',
                      border: isEquipped
                        ? `2px solid ${accentHex}`
                        : `1px solid ${isOwned ? `${accentHex}88` : 'var(--border-subtle)'}`,
                      borderTop: `3px solid ${accentHex}`,
                      borderRadius: 'var(--radius-lg)'
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginBottom: '8px', flexWrap: 'wrap' }}>
                        <span style={{
                          fontSize: '0.67rem',
                          fontWeight: 600,
                          padding: '2px 8px',
                          borderRadius: '999px',
                          background: isLgm ? '#111114' : `${rMeta.color}22`,
                          color: isLgm ? '#ef4444' : rMeta.color,
                          border: `1px solid ${rMeta.color}`
                        }}>
                          {rMeta.shortLabel} • {rMeta.ratingRange}
                        </span>

                        {/* Bespoke Multi-Color Palette Swatch Pill */}
                        <span
                          data-testid={`cosmetic-palette-pill-${item.id}`}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '0.66rem',
                            fontWeight: 600,
                            padding: '2px 7px',
                            borderRadius: '999px',
                            background: 'var(--bg-surface-elevated)',
                            border: `1px solid ${accentHex}66`,
                            color: 'var(--text-secondary)',
                          }}
                          title={`Bảng màu nghệ thuật: ${formatPaletteStyleName(pal?.style)}`}
                        >
                          <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: accentHex }} />
                          <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: secondaryHex }} />
                          <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: highlightHex }} />
                          <span>{formatPaletteStyleName(pal?.style)}</span>
                        </span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '6px', minHeight: '20px' }}>
                        <div>
                          {isFreeDefault && (
                            <span
                              data-testid={`badge-free-starter-${item.id}`}
                              style={{
                                fontSize: '0.67rem',
                                fontWeight: 600,
                                padding: '2px 7px',
                                borderRadius: '999px',
                                background: 'rgba(16, 185, 129, 0.16)',
                                color: '#10b981',
                                border: '1px solid rgba(16, 185, 129, 0.45)',
                              }}
                            >
                              Miễn phí sẵn
                            </span>
                          )}
                        </div>
                        <div>
                          {isEquipped ? (
                            <span style={{ fontSize: '0.69rem', fontWeight: 600, color: 'var(--status-ac-text)' }}>✓ Đang dùng</span>
                          ) : isOwned ? (
                            <span style={{ fontSize: '0.69rem', fontWeight: 600, color: 'var(--accent-cyan)' }}>Đã sở hữu</span>
                          ) : (
                            <span style={{ fontSize: '0.69rem', fontWeight: 600, color: 'var(--text-muted)' }}>Chưa sở hữu</span>
                          )}
                        </div>
                      </div>

                      {/* Live Visual Preview with Student's OWN Avatar & Name */}
                      <div
                        style={{
                          minHeight: '84px',
                          borderRadius: '10px',
                          background: `linear-gradient(135deg, ${accentHex}14 0%, var(--bg-app) 65%, ${secondaryHex}12 100%)`,
                          border: `1px solid ${accentHex}38`,
                          padding: '10px 12px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginBottom: '10px'
                        }}
                      >
                        {item.category === 'avatar_frame' && (
                          <UserAvatar3D
                            avatarUrl={effectiveAvatarUrl}
                            frameId={item.id}
                            name={displayName}
                            serverUrl={serverUrl}
                            size="md"
                          />
                        )}
                        {item.category === 'nameplate' && (
                          <CodeforcesNameplate
                            name={displayName}
                            nameplateId={item.id}
                            style={{ fontSize: '1.04rem', fontWeight: 600 }}
                          />
                        )}
                        {item.category === 'profile_aura' && (
                          <ProfileAuraWrapper
                            auraId={item.id}
                            style={{
                              width: '100%',
                              padding: '8px 12px',
                              borderRadius: '10px',
                              background: 'var(--bg-surface)',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px'
                            }}
                          >
                            <UserAvatar3D avatarUrl={effectiveAvatarUrl} name={displayName} serverUrl={serverUrl} size="sm" />
                            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)' }}>
                              {displayName}
                            </span>
                          </ProfileAuraWrapper>
                        )}
                        {item.category === 'ac_effect' && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <div
                              style={{
                                width: '48px',
                                height: '48px',
                                borderRadius: '50%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                background: `radial-gradient(circle at 30% 30%, ${accentHex} 0%, ${secondaryHex}88 68%, #0f172a 100%)`,
                                border: `2px solid ${accentHex}`,
                                color: '#ffffff',
                                boxShadow: `0 0 16px ${pal?.glow || accentHex}66`,
                              }}
                            >
                              {renderAcEmblemIcon(item.rarity, 22)}
                            </div>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm badges-pressable"
                              onClick={() => previewAcEffect3D(item.id, item.name)}
                              style={{ fontSize: '0.73rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                            >
                              <Play size={12} /> Xem thử AC 3D
                            </button>
                          </div>
                        )}
                        {item.category === 'screen_takeover' && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <div
                              style={{
                                width: '48px',
                                height: '48px',
                                borderRadius: '14px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                background: `linear-gradient(135deg, ${accentHex} 0%, ${secondaryHex} 55%, ${highlightHex} 100%)`,
                                border: `2px solid ${accentHex}`,
                                color: '#ffffff',
                                boxShadow: `0 0 18px ${pal?.glow || accentHex}66`,
                              }}
                            >
                              <Sparkles size={22} />
                            </div>
                            <button
                              type="button"
                              data-testid={`preview-takeover-${item.id}`}
                              className="btn btn-secondary btn-sm badges-pressable"
                              onClick={() =>
                                triggerFullscreenTakeover({
                                  effectId: item.id as TakeoverEffectId,
                                  reason: 'preview',
                                  title: item.name,
                                  subtitle: 'Xem trước hiệu ứng Phủ Kín Màn Hình',
                                })
                              }
                              style={{ fontSize: '0.73rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                            >
                              <Play size={12} /> Xem thử
                            </button>
                          </div>
                        )}
                        {item.category === 'viewport_border' && (
                          <div
                            style={{
                              width: '100%',
                              height: '58px',
                              borderRadius: '10px',
                              border: `2px solid ${accentHex}`,
                              boxShadow: `inset 0 0 14px ${pal?.glow || accentHex}55, 0 0 10px ${secondaryHex}33`,
                              background: `linear-gradient(135deg, ${accentHex}18 0%, var(--bg-surface) 50%, ${secondaryHex}18 100%)`,
                              position: 'relative',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '0.74rem',
                              fontWeight: 600,
                              color: 'var(--text-main)',
                            }}
                          >
                            <span style={{ position: 'absolute', top: '4px', left: '6px', width: '7px', height: '7px', borderRadius: '50%', background: accentHex }} />
                            <span style={{ position: 'absolute', top: '4px', right: '6px', width: '7px', height: '7px', borderRadius: '50%', background: secondaryHex }} />
                            <span style={{ position: 'absolute', bottom: '4px', left: '6px', width: '7px', height: '7px', borderRadius: '50%', background: highlightHex }} />
                            <span style={{ position: 'absolute', bottom: '4px', right: '6px', width: '7px', height: '7px', borderRadius: '50%', background: accentHex }} />
                            <span>Khung Viền 4 Cạnh</span>
                          </div>
                        )}
                        {item.category === 'cursor_trail' && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {[0.35, 0.55, 0.78, 1].map((op, i) => (
                              <span
                                key={i}
                                style={{
                                  width: `${8 + i * 4}px`,
                                  height: `${8 + i * 4}px`,
                                  borderRadius: '50%',
                                  background: i % 2 === 0 ? accentHex : secondaryHex,
                                  opacity: op,
                                  boxShadow: `0 0 ${6 + i * 3}px ${pal?.glow || accentHex}`,
                                }}
                              />
                            ))}
                            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginLeft: '4px' }}>
                              Vệt Chuột & Click
                            </span>
                          </div>
                        )}
                      </div>

                      <h4 style={{ margin: '0 0 3px 0', fontSize: '0.94rem', fontWeight: 600, color: 'var(--text-main)' }}>
                        {item.name}
                      </h4>
                      <p style={{ margin: 0, fontSize: '0.76rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                        {item.description}
                      </p>
                    </div>

                    {/* Action Footer: Equip/Unequip if Owned, or Buy via Shards / Points */}
                    <div style={{ display: 'flex', gap: '7px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)', flexWrap: 'wrap' }}>
                      {isOwned ? (
                        <button
                          type="button"
                          data-testid={`equip-btn-${item.id}`}
                          className={`btn btn-sm ${isEquipped ? 'btn-outline' : 'btn-primary'}`}
                          disabled={isBusy}
                          onClick={() => handleEquipCosmetic(item.category, isEquipped ? null : item.id)}
                          style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontWeight: 600 }}
                        >
                          <Check size={14} />
                          {isEquipped ? 'Đang dùng (Gỡ)' : 'Trang bị'}
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            data-testid={`buy-shards-${item.id}`}
                            className="btn btn-primary btn-sm"
                            disabled={isBusy || cosmetics.shards < item.shardPrice}
                            onClick={() => handleBuyCosmetic(item, 'shards')}
                            style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px', fontSize: '0.73rem', fontWeight: 600 }}
                            title={`Đổi bằng ${item.shardPrice} Mảnh Rating`}
                          >
                            <Gem size={12} /> {item.shardPrice} Mảnh
                          </button>

                          {item.pointsPrice !== null ? (
                            <button
                              type="button"
                              data-testid={`buy-points-${item.id}`}
                              className="btn btn-secondary btn-sm"
                              disabled={isBusy || myPoints < item.pointsPrice}
                              onClick={() => handleBuyCosmetic(item, 'points')}
                              style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px', fontSize: '0.73rem', fontWeight: 600 }}
                              title={`Đổi bằng ${item.pointsPrice} Điểm thưởng`}
                            >
                              <Star size={12} /> {item.pointsPrice}đ
                            </button>
                          ) : (
                            <span style={{ fontSize: '0.68rem', fontWeight: 600, color: '#ef4444', alignSelf: 'center', padding: '0 4px' }}>
                              Chỉ Gacha / Mảnh
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          TAB 4: ĐỔI QUÀ HIỆN VẬT (Physical Rewards + 3D GiftBox + History)
          ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'rewards' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '18px' }}>
            {rewards.filter(r => r.isActive).map(reward => {
              const canAfford = myPoints >= reward.pointsRequired;
              const hasStock = reward.stock > 0;
              const isRedeeming = redeemingRewardId === reward.id;

              return (
                <div
                  key={reward.id}
                  className="glass-card"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    padding: '22px',
                    background: 'var(--bg-surface)',
                    position: 'relative'
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                      <span style={{ fontSize: '2.8rem' }}>{reward.icon || '🎁'}</span>
                      <span className={`badge ${hasStock ? 'badge-primary' : 'badge-outline'}`} style={{ fontSize: '0.72rem' }}>
                        {hasStock ? `Còn ${reward.stock} cái` : 'Hết hàng'}
                      </span>
                    </div>

                    <h3 style={{ fontSize: '1.12rem', margin: '0 0 6px 0', color: 'var(--text-main)' }}>
                      {reward.name}
                    </h3>
                    <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '16px', minHeight: '38px', lineHeight: 1.4 }}>
                      {reward.description || 'Phần thưởng trao tay trực tiếp cho các bạn học sinh có kết quả học tập xuất sắc.'}
                    </p>

                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginBottom: '18px' }}>
                      <span style={{ fontSize: '1.35rem', fontWeight: 600, color: 'var(--medal-gold-text)' }}>
                        ⭐ {reward.pointsRequired}
                      </span>
                      <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>điểm</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className={`btn ${canAfford && hasStock ? 'btn-primary' : 'btn-outline'}`}
                      disabled={!canAfford || !hasStock || isRedeeming}
                      onClick={() => handleRedeemReward(reward)}
                      style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '10px' }}
                    >
                      <ShoppingBag size={16} />
                      {isRedeeming
                        ? 'Đang đổi...'
                        : !hasStock
                        ? 'Tạm hết hàng'
                        : !canAfford
                        ? `Thiếu ${reward.pointsRequired - myPoints}đ`
                        : 'Đổi quà ngay'}
                    </button>

                    <button
                      type="button"
                      className="btn btn-outline"
                      title="Xem trước hiệu ứng mở hộp quà 3D (không trừ điểm)"
                      onClick={() =>
                        setGiftBoxReward({
                          name: reward.name,
                          icon: reward.icon || '🎁',
                          pointsSpent: reward.pointsRequired,
                          status: 'PREVIEW',
                          isPreview: true,
                        })
                      }
                      style={{ padding: '10px 12px', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem', fontWeight: 600, whiteSpace: 'nowrap' }}
                    >
                      <Sparkles size={14} /> Xem trước 3D
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Redemption History Table */}
          <div>
            <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-main)', margin: '0 0 12px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Clock size={16} color="var(--accent-cyan)" /> Lịch Sử Đổi Quà Hiện Vật ({myRedemptions.length})
            </h3>
            <div className="arena-problem-table-container">
              <table className="desktop-data-table">
                <thead>
                  <tr>
                    <th style={{ width: '60px', textAlign: 'center' }}>Icon</th>
                    <th>Phần Thưởng Đã Đổi</th>
                    <th style={{ width: '120px', textAlign: 'center' }}>Điểm Trừ</th>
                    <th style={{ width: '180px' }}>Thời Gian Yêu Cầu</th>
                    <th style={{ width: '140px', textAlign: 'center' }}>Trạng Thái</th>
                    <th style={{ width: '140px', textAlign: 'right' }}>Hướng Dẫn</th>
                  </tr>
                </thead>
                <tbody>
                  {myRedemptions.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                        Bạn chưa đổi phần thưởng hiện vật nào. Hãy tích lũy điểm từ các bài tập và kỳ thi .
                      </td>
                    </tr>
                  ) : (
                    myRedemptions.map(r => {
                      const statusBadge = r.status === 'CLAIMED'
                        ? { label: 'Đã nhận quà', color: 'var(--accent-emerald)', desc: 'Hoàn tất' }
                        : r.status === 'APPROVED'
                        ? { label: 'Đã được duyệt', color: 'var(--accent-cyan)', desc: 'Gặp Thầy/Cô để nhận' }
                        : r.status === 'REJECTED'
                        ? { label: 'Bị từ chối', color: 'var(--status-wa-text)', desc: 'Đã hoàn điểm lại' }
                        : { label: 'Chờ duyệt', color: 'var(--accent-amber)', desc: 'Đang xử lý' };

                      return (
                        <tr key={r.id} className="data-table-row">
                          <td style={{ textAlign: 'center', fontSize: '1.4rem' }}>{r.rewardIcon || '🎁'}</td>
                          <td><strong style={{ color: 'var(--text-main)' }}>{r.rewardName}</strong></td>
                          <td style={{ textAlign: 'center', fontWeight: 600, color: 'var(--accent-amber)' }}>-{r.pointsSpent}đ</td>
                          <td style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{new Date(r.requestedAt).toLocaleString('vi-VN')}</td>
                          <td style={{ textAlign: 'center' }}>
                            <span style={{ color: statusBadge.color, fontWeight: 600, fontSize: '0.8rem' }}>{statusBadge.label}</span>
                          </td>
                          <td style={{ textAlign: 'right', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{statusBadge.desc}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3D Gift Box Unboxing Modal (Physical Rewards) */}
      <GiftBox3DModal
        isOpen={Boolean(giftBoxReward)}
        reward={giftBoxReward}
        onClose={() => setGiftBoxReward(null)}
      />

      {/* 3D Gacha Reveal Modal (x1 & x10) */}
      <GachaReveal3DModal
        isOpen={isGachaModalOpen}
        results={gachaModalResults}
        userName={displayName}
        avatarUrl={effectiveAvatarUrl}
        serverUrl={serverUrl}
        equipped={cosmetics.equipped}
        onEquipItem={handleEquipCosmetic}
        onRollAgain={(cnt) => handleRollGacha(cnt)}
        canRollAgain={cosmetics.config.gachaEnabled && (gachaModalResults.length > 1 ? canAffordTen : canAffordSingle)}
        rollingAgain={rollingCount !== null}
        onClose={() => setIsGachaModalOpen(false)}
      />

      {/* 3D Collector Loadout Showcase Theater Modal */}
      {isLoadoutShowcaseOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="loadout3d-backdrop"
          data-testid="loadout-showcase-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Sân Khấu Trình Diễn Combo 3D"
          onClick={() => setIsLoadoutShowcaseOpen(false)}
        >
          <div
            className="loadout3d-rays"
            style={{
              ['--stage-glow' as string]: isShowcaseTopLgm
                ? 'rgba(239, 68, 68, 0.78)'
                : `${showcaseTopRarityMeta.color}99`,
            }}
            aria-hidden="true"
          />

          <div ref={showcaseScopeRef} className="loadout3d-panel" onClick={e => e.stopPropagation()}>
            {/* Header */}
            <div
              style={{
                padding: '15px 22px',
                borderBottom: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface-elevated)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    background: isShowcaseTopLgm
                      ? 'linear-gradient(135deg, #111114, #dc2626)'
                      : `linear-gradient(135deg, ${showcaseTopRarityMeta.color}, #4f46e5)`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#ffffff',
                    boxShadow: `0 0 18px ${showcaseTopRarityMeta.color}66`,
                  }}
                >
                  <Crown size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-main)' }}>
                    🎬 Sân Khấu Trình Diễn Combo 3D — Collector Theater
                  </h3>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                    Di chuột lên Thẻ Nhà Vô Địch để nghiêng 3D Holographic & kích nổ hiệu ứng AC đang trang bị!
                  </div>
                </div>
              </div>

              <button
                type="button"
                aria-label="Đóng Sân Khấu 3D"
                data-testid="loadout-showcase-close-btn"
                onClick={() => setIsLoadoutShowcaseOpen(false)}
                style={{
                  background: 'transparent',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '8px',
                  color: 'var(--text-secondary)',
                  padding: '6px',
                  cursor: 'pointer',
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Stage Body: Interactive 3D Holo Champion Card + 4 Equipped Slots */}
            <div
              style={{
                padding: '22px 24px',
                overflowY: 'auto',
                overscrollBehavior: 'contain',
                display: 'grid',
                gridTemplateColumns: 'minmax(290px, 1.05fr) minmax(300px, 1fr)',
                gap: '20px',
                alignItems: 'stretch',
              }}
            >
              {/* Left: Interactive 3D Mouse-Tilt Holographic Champion Card */}
              <div
                className="loadout3d-champion-card"
                data-testid="loadout-champion-card"
                onMouseMove={handleShowcaseHoloMove}
                onMouseLeave={handleShowcaseHoloLeave}
                style={{
                  border: `2px solid ${isShowcaseTopLgm ? '#ef4444' : showcaseTopRarityMeta.color}`,
                  boxShadow: `0 22px 50px ${showcaseTopRarityMeta.color}44, inset 0 1px 0 rgba(255,255,255,0.22)`,
                  background: isShowcaseTopLgm
                    ? 'linear-gradient(145deg, #09090d 0%, #3b0a10 52%, #110508 100%)'
                    : `linear-gradient(145deg, ${showcaseTopRarityMeta.color}28 0%, var(--bg-surface-elevated) 68%)`,
                }}
              >
                <div className="loadout3d-holo-glare" aria-hidden="true" />
                <ProfileAuraWrapper
                  auraId={cosmetics.equipped.profile_aura}
                  style={{
                    height: '100%',
                    padding: '24px 20px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '16px',
                    position: 'relative',
                    zIndex: 2,
                  }}
                >
                  <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 600,
                        letterSpacing: '0em',
                        textTransform: 'none',
                        padding: '3px 10px',
                        borderRadius: '999px',
                        background: isShowcaseTopLgm ? '#111114' : `${showcaseTopRarityMeta.color}28`,
                        color: isShowcaseTopLgm ? '#ef4444' : showcaseTopRarityMeta.color,
                        border: `1.5px solid ${showcaseTopRarityMeta.color}`,
                      }}
                    >
                      ★ {showcaseTopRarityMeta.label} ({showcaseTopRarityMeta.ratingRange})
                    </span>
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 600,
                        color: isShowcaseTopLgm ? '#fca5a5' : 'var(--text-muted)',
                        fontFamily: 'var(--font-mono)',
                      }}
                    >
                      {ownedSet.size}/{catalogItems.length} RELICS
                    </span>
                  </div>

                  {/* Centerpiece XL 3D Avatar + Nameplate */}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '14px', padding: '10px 0' }}>
                    <UserAvatar3D
                      avatarUrl={effectiveAvatarUrl}
                      frameId={cosmetics.equipped.avatar_frame}
                      name={displayName}
                      serverUrl={serverUrl}
                      size="xl"
                    />
                    <div
                      style={{
                        padding: '6px 16px',
                        borderRadius: '10px',
                        background: 'var(--bg-surface)',
                        border: `1px solid ${showcaseTopRarityMeta.color}66`,
                        boxShadow: `0 6px 20px ${showcaseTopRarityMeta.color}28`,
                      }}
                    >
                      <CodeforcesNameplate
                        name={displayName}
                        nameplateId={cosmetics.equipped.nameplate}
                        style={{ fontSize: '1.35rem', fontWeight: 600 }}
                      />
                    </div>
                  </div>

                  {/* Mini Champion Stats Row */}
                  <div
                    style={{
                      width: '100%',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                      gap: '8px',
                    }}
                  >
                    <div style={{ padding: '8px', borderRadius: '10px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                      <div style={{ fontSize: '0.64rem', fontWeight: 600, color: 'var(--text-muted)' }}>ĐIỂM</div>
                      <div style={{ fontSize: '0.96rem', fontWeight: 600, color: 'var(--medal-gold-text)' }}>{myPoints}</div>
                    </div>
                    <div style={{ padding: '8px', borderRadius: '10px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                      <div style={{ fontSize: '0.64rem', fontWeight: 600, color: 'var(--text-muted)' }}>HUY HIỆU</div>
                      <div style={{ fontSize: '0.96rem', fontWeight: 600, color: 'var(--accent-cyan)' }}>{unlockedIds.size}</div>
                    </div>
                    <div style={{ padding: '8px', borderRadius: '10px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                      <div style={{ fontSize: '0.64rem', fontWeight: 600, color: 'var(--text-muted)' }}>CHUỖI</div>
                      <div style={{ fontSize: '0.96rem', fontWeight: 600, color: 'var(--accent-amber)' }}>{user?.streak || 0}d</div>
                    </div>
                  </div>
                </ProfileAuraWrapper>
              </div>

              {/* Right: All 4 Equipped Cosmetic Slots + Live AC Detonation Control */}
              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Layers size={15} color="var(--accent-purple)" /> 4 Ô Trang Bị Hiệu Ứng Codeforces
                  </div>

                  {LOADOUT_SLOTS.map(slot => {
                    const equippedId = cosmetics.equipped[slot.category];
                    const item = equippedId ? COSMETIC_ITEM_BY_ID[equippedId] : null;
                    const rMeta = item ? RARITY_BY_ID[item.rarity] : null;
                    const isLgmSlot = item?.rarity === 'legendary_grandmaster';

                    return (
                      <div
                        key={slot.category}
                        className="loadout3d-slot-row"
                        data-testid={`loadout-slot-${slot.category}`}
                        style={{
                          padding: '11px 14px',
                          borderRadius: '12px',
                          background: 'var(--bg-surface-elevated)',
                          border: `1.5px solid ${rMeta ? `${rMeta.color}88` : 'var(--border-subtle)'}`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'none', letterSpacing: '0em' }}>
                            {slot.label}
                          </div>
                          <div
                            style={{
                              fontSize: '0.9rem',
                              fontWeight: 600,
                              color: item ? 'var(--text-main)' : 'var(--text-secondary)',
                              marginTop: '2px',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {item ? item.name : 'Mặc định (Chưa trang bị)'}
                          </div>
                        </div>

                        {rMeta ? (
                          <span
                            style={{
                              flexShrink: 0,
                              fontSize: '0.68rem',
                              fontWeight: 600,
                              padding: '3px 9px',
                              borderRadius: '999px',
                              background: isLgmSlot ? '#111114' : `${rMeta.color}22`,
                              color: isLgmSlot ? '#ef4444' : rMeta.color,
                              border: `1px solid ${rMeta.color}`,
                            }}
                          >
                            {rMeta.shortLabel} ({rMeta.ratingRange})
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => {
                              setEffectCategoryFilter(slot.category);
                              setActiveTab('effects');
                              setIsLoadoutShowcaseOpen(false);
                            }}
                            style={{ fontSize: '0.7rem', padding: '3px 9px', fontWeight: 600, flexShrink: 0 }}
                          >
                            Chọn đồ →
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Integrated AC Effect Trigger + Auto-Fire Option */}
                <div
                  style={{
                    padding: '14px 16px',
                    borderRadius: '14px',
                    background: 'var(--bg-app)',
                    border: '1px solid var(--border-medium)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <button
                    type="button"
                    className="btn btn-primary"
                    data-testid="loadout-showcase-fire-ac-btn"
                    onClick={fireEquippedAcShowcase}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      borderRadius: '12px',
                      fontWeight: 600,
                      fontSize: '0.92rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      background: isShowcaseTopLgm
                        ? 'linear-gradient(125deg, #991b1b 0%, #ef4444 50%, #111114 100%)'
                        : 'linear-gradient(125deg, #4f46e5 0%, #c026d3 55%, #ef4444 100%)',
                      border: '1.5px solid rgba(255,255,255,0.28)',
                      boxShadow: '0 10px 26px rgba(192, 38, 211, 0.4)',
                    }}
                  >
                    <span>Kích Nổ Hiệu Ứng AC Hiện Tại</span>
                  </button>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={autoFireLoadoutAc}
                        onChange={e => setAutoFireLoadoutAc(e.target.checked)}
                      />
                      Tự động kích nổ AC khi mở sân khấu
                    </label>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => {
                        setActiveTab('effects');
                        setIsLoadoutShowcaseOpen(false);
                      }}
                      style={{ fontSize: '0.72rem', padding: '3px 10px', fontWeight: 600 }}
                    >
                      Mở Tủ Đồ Effects
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
