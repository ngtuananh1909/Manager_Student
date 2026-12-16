export type CodeforcesRarity =
  | 'newbie'
  | 'pupil'
  | 'specialist'
  | 'expert'
  | 'candidate_master'
  | 'master'
  | 'grandmaster'
  | 'legendary_grandmaster';

export type CosmeticCategory =
  | 'ac_effect'
  | 'avatar_frame'
  | 'nameplate'
  | 'profile_aura'
  | 'screen_takeover'
  | 'viewport_border'
  | 'cursor_trail';

export type CosmeticPaletteStyle =
  | 'silver_spark'
  | 'pastel_cloud'
  | 'emerald_leaf'
  | 'sakura_mint'
  | 'cyan_crystal'
  | 'lavender_mist'
  | 'sapphire_shield'
  | 'amber_forge'
  | 'violet_eclipse'
  | 'midnight_aurora'
  | 'coral_sunset'
  | 'golden_phoenix'
  | 'emerald_lotus'
  | 'neon_synthwave'
  | 'crimson_warp'
  | 'abyssal_frost'
  | 'solaris_gold'
  | 'lgm_singularity'
  | 'celestial_prism'
  | 'sakura_dragon'
  | 'event_horizon_crownfall'
  | 'eclipse_sever'
  | 'void_infinity'
  | 'jade_dragon'
  | 'solar_phoenix'
  | 'thunder_sovereign'
  | 'glacial_seraph'
  | 'blood_moon_rose';

export interface CosmeticPalette {
  primary: string;
  secondary: string;
  accent: string;
  glow: string;
  style: CosmeticPaletteStyle;
}

export interface CodeforcesRarityMeta {
  id: CodeforcesRarity;
  label: string;
  shortLabel: string;
  ratingRange: string;
  rankOrder: number;
  color: string;
  darkTextColor: string;
  lightTextColor: string;
  weight: number;
  dropPercent: number;
  dupShards: number;
  shardPrice: number;
  pointsPrice: number | null;
}

export interface CosmeticItem {
  id: string;
  category: CosmeticCategory;
  rarity: CodeforcesRarity;
  name: string;
  description: string;
  shardPrice: number;
  pointsPrice: number | null;
  isDefaultFree?: boolean;
  previewMode?: string;
  palette: CosmeticPalette;
}

export interface EquippedCosmetics {
  ac_effect: string | null;
  avatar_frame: string | null;
  nameplate: string | null;
  profile_aura: string | null;
  screen_takeover?: string | null;
  viewport_border?: string | null;
  cursor_trail?: string | null;
}

export interface CosmeticsConfig {
  gachaEnabled: boolean;
  singlePullPoints: number;
  tenPullPoints: number;
  allowAvatarUpload: boolean;
  globalSpectacleBanners?: boolean;
}

export interface GlobalSpectacleEvent {
  id: string;
  type: 'gacha_rare' | 'first_blood' | 'ac_streak';
  userId: string;
  userName: string;
  avatarUrl?: string | null;
  equippedCosmetics?: EquippedCosmetics;
  rarity?: CodeforcesRarity;
  itemId?: string;
  itemName?: string;
  problemCode?: string;
  problemTitle?: string;
  streakCount?: number;
  createdAt: string;
}

export interface AvatarPresetMeta {
  id: string;
  label: string;
  bg: string;
  accent: string;
}

export const EMPTY_EQUIPPED_COSMETICS: EquippedCosmetics = {
  ac_effect: null,
  avatar_frame: null,
  nameplate: null,
  profile_aura: null,
  screen_takeover: null,
  viewport_border: null,
  cursor_trail: null,
};

export const PITY_THRESHOLDS = {
  cm: 10,
  master: 25,
  gm: 50,
  lgm: 80,
} as const;

export const CODEFORCES_RARITIES: ReadonlyArray<CodeforcesRarityMeta> = [
  {
    id: 'newbie',
    label: 'Newbie',
    shortLabel: 'Newbie',
    ratingRange: '< 1200',
    rankOrder: 1,
    color: '#808080',
    darkTextColor: '#cbd5e1',
    lightTextColor: '#475569',
    weight: 340,
    dropPercent: 34,
    dupShards: 10,
    shardPrice: 50,
    pointsPrice: 80,
  },
  {
    id: 'pupil',
    label: 'Pupil',
    shortLabel: 'Pupil',
    ratingRange: '1200+',
    rankOrder: 2,
    color: '#22c55e',
    darkTextColor: '#4ade80',
    lightTextColor: '#15803d',
    weight: 260,
    dropPercent: 26,
    dupShards: 20,
    shardPrice: 100,
    pointsPrice: 150,
  },
  {
    id: 'specialist',
    label: 'Specialist',
    shortLabel: 'Specialist',
    ratingRange: '1400+',
    rankOrder: 3,
    color: '#03A89E',
    darkTextColor: '#2dd4bf',
    lightTextColor: '#0f766e',
    weight: 170,
    dropPercent: 17,
    dupShards: 35,
    shardPrice: 180,
    pointsPrice: 260,
  },
  {
    id: 'expert',
    label: 'Expert',
    shortLabel: 'Expert',
    ratingRange: '1600+',
    rankOrder: 4,
    color: '#3b82f6',
    darkTextColor: '#60a5fa',
    lightTextColor: '#1d4ed8',
    weight: 110,
    dropPercent: 11,
    dupShards: 60,
    shardPrice: 300,
    pointsPrice: 420,
  },
  {
    id: 'candidate_master',
    label: 'Candidate Master',
    shortLabel: 'CM',
    ratingRange: '1900+',
    rankOrder: 5,
    color: '#c026d3',
    darkTextColor: '#e879f9',
    lightTextColor: '#86198f',
    weight: 65,
    dropPercent: 6.5,
    dupShards: 110,
    shardPrice: 520,
    pointsPrice: 700,
  },
  {
    id: 'master',
    label: 'Master',
    shortLabel: 'Master',
    ratingRange: '2100+',
    rankOrder: 6,
    color: '#FF8C00',
    darkTextColor: '#fb923c',
    lightTextColor: '#c2410c',
    weight: 35,
    dropPercent: 3.5,
    dupShards: 200,
    shardPrice: 900,
    pointsPrice: 1200,
  },
  {
    id: 'grandmaster',
    label: 'Grandmaster',
    shortLabel: 'GM',
    ratingRange: '2400+',
    rankOrder: 7,
    color: '#EF4444',
    darkTextColor: '#f87171',
    lightTextColor: '#b91c1c',
    weight: 15,
    dropPercent: 1.5,
    dupShards: 380,
    shardPrice: 1500,
    pointsPrice: 2000,
  },
  {
    id: 'legendary_grandmaster',
    label: 'Legendary Grandmaster',
    shortLabel: 'LGM',
    ratingRange: '3000+',
    rankOrder: 8,
    color: '#DC2626',
    darkTextColor: '#ef4444',
    lightTextColor: '#b91c1c',
    weight: 5,
    dropPercent: 0.5,
    dupShards: 750,
    shardPrice: 2400,
    pointsPrice: null,
  },
];

export const RARITY_BY_ID: Record<CodeforcesRarity, CodeforcesRarityMeta> = CODEFORCES_RARITIES.reduce(
  (acc, r) => {
    acc[r.id] = r;
    return acc;
  },
  {} as Record<CodeforcesRarity, CodeforcesRarityMeta>
);

/** 20 Bespoke Multi-Color Artistic Palettes across 8 Craftsmanship Tiers */
export const COSMETIC_PALETTES: Readonly<Record<CosmeticPaletteStyle, CosmeticPalette>> = {
  silver_spark: { primary: '#94a3b8', secondary: '#e2e8f0', accent: '#cbd5e1', glow: '#94a3b8', style: 'silver_spark' },
  pastel_cloud: { primary: '#7dd3fc', secondary: '#fef3c7', accent: '#bae6fd', glow: '#38bdf8', style: 'pastel_cloud' },

  emerald_leaf: { primary: '#22c55e', secondary: '#86efac', accent: '#4ade80', glow: '#22c55e', style: 'emerald_leaf' },
  sakura_mint: { primary: '#34d399', secondary: '#f9a8d4', accent: '#6ee7b7', glow: '#f472b6', style: 'sakura_mint' },

  cyan_crystal: { primary: '#06b6d4', secondary: '#67e8f9', accent: '#2dd4bf', glow: '#06b6d4', style: 'cyan_crystal' },
  lavender_mist: { primary: '#a78bfa', secondary: '#e2e8f0', accent: '#c4b5fd', glow: '#8b5cf6', style: 'lavender_mist' },

  sapphire_shield: { primary: '#3b82f6', secondary: '#93c5fd', accent: '#60a5fa', glow: '#2563eb', style: 'sapphire_shield' },
  amber_forge: { primary: '#f59e0b', secondary: '#b45309', accent: '#fcd34d', glow: '#d97706', style: 'amber_forge' },

  violet_eclipse: { primary: '#c026d3', secondary: '#4c1d95', accent: '#e879f9', glow: '#a855f7', style: 'violet_eclipse' },
  midnight_aurora: { primary: '#14b8a6', secondary: '#4338ca', accent: '#5eead4', glow: '#2dd4bf', style: 'midnight_aurora' },
  coral_sunset: { primary: '#fb7185', secondary: '#f59e0b', accent: '#fda4af', glow: '#f43f5e', style: 'coral_sunset' },

  golden_phoenix: { primary: '#ff8c00', secondary: '#fbbf24', accent: '#fde047', glow: '#f59e0b', style: 'golden_phoenix' },
  emerald_lotus: { primary: '#10b981', secondary: '#fbbf24', accent: '#6ee7b7', glow: '#059669', style: 'emerald_lotus' },
  neon_synthwave: { primary: '#ec4899', secondary: '#06b6d4', accent: '#f472b6', glow: '#22d3ee', style: 'neon_synthwave' },

  crimson_warp: { primary: '#ef4444', secondary: '#991b1b', accent: '#fca5a5', glow: '#dc2626', style: 'crimson_warp' },
  abyssal_frost: { primary: '#38bdf8', secondary: '#e2e8f0', accent: '#bae6fd', glow: '#0ea5e9', style: 'abyssal_frost' },
  solaris_gold: { primary: '#eab308', secondary: '#fef9c3', accent: '#fde047', glow: '#facc15', style: 'solaris_gold' },

  lgm_singularity: { primary: '#dc2626', secondary: '#09090b', accent: '#f87171', glow: '#ef4444', style: 'lgm_singularity' },
  celestial_prism: { primary: '#a855f7', secondary: '#38bdf8', accent: '#fde047', glow: '#ec4899', style: 'celestial_prism' },
  sakura_dragon: { primary: '#f43f5e', secondary: '#f9a8d4', accent: '#fbbf24', glow: '#fb7185', style: 'sakura_dragon' },
  event_horizon_crownfall: { primary: '#06131f', secondary: '#0b2635', accent: '#f6d98b', glow: '#79e7e2', style: 'event_horizon_crownfall' },
  eclipse_sever: { primary: '#ff1e42', secondary: '#12040a', accent: '#ffd166', glow: '#ff3b5c', style: 'eclipse_sever' },
  void_infinity: { primary: '#7c3aed', secondary: '#090414', accent: '#38bdf8', glow: '#e879f9', style: 'void_infinity' },
  jade_dragon: { primary: '#10b981', secondary: '#064e3b', accent: '#fbbf24', glow: '#34d399', style: 'jade_dragon' },
  solar_phoenix: { primary: '#f97316', secondary: '#450a0a', accent: '#fde047', glow: '#fb923c', style: 'solar_phoenix' },
  thunder_sovereign: { primary: '#8b5cf6', secondary: '#1e1b4b', accent: '#22d3ee', glow: '#a78bfa', style: 'thunder_sovereign' },
  glacial_seraph: { primary: '#0ea5e9', secondary: '#0f172a', accent: '#e0f2fe', glow: '#7dd3fc', style: 'glacial_seraph' },
  blood_moon_rose: { primary: '#be123c', secondary: '#1f040c', accent: '#fbbf24', glow: '#fb7185', style: 'blood_moon_rose' },
};

/** Darker WCAG-AA-legible palette text colors for Light & Cozy Pastel Bento backgrounds */
export const COSMETIC_LIGHT_TEXT_BY_STYLE: Readonly<Record<CosmeticPaletteStyle, { primary: string; secondary: string }>> = {
  silver_spark: { primary: '#475569', secondary: '#64748b' },
  pastel_cloud: { primary: '#0369a1', secondary: '#b45309' },
  emerald_leaf: { primary: '#15803d', secondary: '#166534' },
  sakura_mint: { primary: '#047857', secondary: '#be185d' },
  cyan_crystal: { primary: '#0e7490', secondary: '#0f766e' },
  lavender_mist: { primary: '#6d28d9', secondary: '#4c1d95' },
  sapphire_shield: { primary: '#1d4ed8', secondary: '#1e40af' },
  amber_forge: { primary: '#b45309', secondary: '#92400e' },
  violet_eclipse: { primary: '#86198f', secondary: '#581c87' },
  midnight_aurora: { primary: '#0f766e', secondary: '#3730a3' },
  coral_sunset: { primary: '#be123c', secondary: '#b45309' },
  golden_phoenix: { primary: '#c2410c', secondary: '#b45309' },
  emerald_lotus: { primary: '#047857', secondary: '#b45309' },
  neon_synthwave: { primary: '#be185d', secondary: '#0e7490' },
  crimson_warp: { primary: '#b91c1c', secondary: '#7f1d1d' },
  abyssal_frost: { primary: '#0369a1', secondary: '#334155' },
  solaris_gold: { primary: '#a16207', secondary: '#92400e' },
  lgm_singularity: { primary: '#b91c1c', secondary: '#111111' },
  celestial_prism: { primary: '#7e22ce', secondary: '#0369a1' },
  sakura_dragon: { primary: '#be123c', secondary: '#b45309' },
  event_horizon_crownfall: { primary: '#374151', secondary: '#92400e' },
  eclipse_sever: { primary: '#be123c', secondary: '#92400e' },
  void_infinity: { primary: '#6d28d9', secondary: '#0369a1' },
  jade_dragon: { primary: '#047857', secondary: '#b45309' },
  solar_phoenix: { primary: '#c2410c', secondary: '#b45309' },
  thunder_sovereign: { primary: '#5b21b6', secondary: '#0e7490' },
  glacial_seraph: { primary: '#0369a1', secondary: '#4338ca' },
  blood_moon_rose: { primary: '#9f1239', secondary: '#92400e' },
};

const P = COSMETIC_PALETTES;

export const COSMETIC_ITEMS: ReadonlyArray<CosmeticItem> = [
  // ── 1. AC 3D Effects (20 items across 8 tiers) ─────────────────────────────
  { id: 'ac_newbie_spark', category: 'ac_effect', rarity: 'newbie', name: 'Newbie Spark 3D', description: 'Tia sáng bạc khởi đầu khi đạt AC đầu tiên.', shardPrice: 50, pointsPrice: 80, previewMode: 'medal3d', palette: P.silver_spark },
  { id: 'ac_newbie_pastel_cloud', category: 'ac_effect', rarity: 'newbie', name: 'Pastel Cloud Burst', description: 'Đám mây xanh trời–kem dịu mắt bung nở nhẹ nhàng khi AC.', shardPrice: 50, pointsPrice: 80, previewMode: 'medal3d', palette: P.pastel_cloud },

  { id: 'ac_pupil_leaf', category: 'ac_effect', rarity: 'pupil', name: 'Pupil Emerald Leaf', description: 'Lá ngọc lục bảo bung nở nhẹ nhàng khi AC.', shardPrice: 100, pointsPrice: 150, previewMode: 'medal3d', palette: P.emerald_leaf },
  { id: 'ac_pupil_sakura_mint', category: 'ac_effect', rarity: 'pupil', name: 'Sakura Mint Petals', description: 'Cánh hoa anh đào hồng phấn hòa cùng làn gió bạc hà khi giải bài.', shardPrice: 100, pointsPrice: 150, previewMode: 'holoCard3d', palette: P.sakura_mint },

  { id: 'ac_specialist_crystal', category: 'ac_effect', rarity: 'specialist', name: 'Specialist Cyan Crystal', description: 'Tinh thể lam ngọc xoay 3D rực rỡ khi giải bài.', shardPrice: 180, pointsPrice: 260, previewMode: 'cubeBurst3d', palette: P.cyan_crystal },
  { id: 'ac_specialist_lavender_mist', category: 'ac_effect', rarity: 'specialist', name: 'Lavender Mist Prism', description: 'Lăng kính oải hương ánh bạc xoay 3D tinh tế.', shardPrice: 180, pointsPrice: 260, previewMode: 'cubeBurst3d', palette: P.lavender_mist },

  { id: 'ac_expert_shield', category: 'ac_effect', rarity: 'expert', name: 'Expert Cobalt Shield', description: 'Khiên ánh xanh Expert xoay 3D uy lực.', shardPrice: 300, pointsPrice: 420, previewMode: 'holoCard3d', palette: P.sapphire_shield },
  { id: 'ac_expert_amber_forge', category: 'ac_effect', rarity: 'expert', name: 'Amber Forge Strike', description: 'Tia lửa hổ phách–đồng cổ rực cháy đậm chất lò rèn thuật toán.', shardPrice: 300, pointsPrice: 420, previewMode: 'cyberStrike3d', palette: P.amber_forge },

  { id: 'ac_cm_eclipse', category: 'ac_effect', rarity: 'candidate_master', name: 'Candidate Master Eclipse', description: 'Nhật thực tím huyền ảo kèm vòng sáng 3D.', shardPrice: 520, pointsPrice: 700, previewMode: 'warpPortal3d', palette: P.violet_eclipse },
  { id: 'ac_cm_midnight_aurora', category: 'ac_effect', rarity: 'candidate_master', name: 'Midnight Aurora Wave', description: 'Cực quang ngọc lam–chàm đêm cuốn vòng 3D ngoạn mục.', shardPrice: 520, pointsPrice: 700, previewMode: 'warpPortal3d', palette: P.midnight_aurora },
  { id: 'ac_cm_coral_sunset', category: 'ac_effect', rarity: 'candidate_master', name: 'Coral Sunset Flare', description: 'Ánh hoàng hôn san hô–vàng hồng bung tỏa rực rỡ.', shardPrice: 520, pointsPrice: 700, previewMode: 'supernova3d', palette: P.coral_sunset },

  { id: 'ac_master_phoenix', category: 'ac_effect', rarity: 'master', name: 'Master Solar Phoenix', description: 'Hào quang cam vàng rực cháy khi AC.', shardPrice: 900, pointsPrice: 1200, previewMode: 'supernova3d', palette: P.golden_phoenix },
  { id: 'ac_master_emerald_lotus', category: 'ac_effect', rarity: 'master', name: 'Emerald Lotus Bloom', description: 'Đóa sen ngọc bích viền vàng kim nở rộ cùng sóng xung kích 3D.', shardPrice: 900, pointsPrice: 1200, previewMode: 'supernova3d', palette: P.emerald_lotus },
  { id: 'ac_master_neon_synthwave', category: 'ac_effect', rarity: 'master', name: 'Neon Synthwave Overdrive', description: 'Lưới laser hồng neon–cyan 80s kèm sấm chớp Cyber.', shardPrice: 900, pointsPrice: 1200, previewMode: 'cyberStrike3d', palette: P.neon_synthwave },

  { id: 'ac_gm_crimson_warp', category: 'ac_effect', rarity: 'grandmaster', name: 'Grandmaster Crimson Warp', description: 'Cổng không gian đỏ thẫm 3D đẳng cấp GM.', shardPrice: 1500, pointsPrice: 2000, previewMode: 'warpPortal3d', palette: P.crimson_warp },
  { id: 'ac_gm_abyssal_frost', category: 'ac_effect', rarity: 'grandmaster', name: 'Abyssal Frost Nova', description: 'Bão băng bạch kim–xanh băng tinh khiết nổ tung toàn màn hình.', shardPrice: 1500, pointsPrice: 2000, previewMode: 'cyberStrike3d', palette: P.abyssal_frost },
  { id: 'ac_gm_solaris_gold', category: 'ac_effect', rarity: 'grandmaster', name: 'Solaris Imperial Gold', description: 'Vương quang hoàng kim–ngà voi rực chói như mặt trời.', shardPrice: 1500, pointsPrice: 2000, previewMode: 'supernova3d', palette: P.solaris_gold },

  { id: 'ac_lgm_singularity', category: 'ac_effect', rarity: 'legendary_grandmaster', name: 'LGM Singularity 3D', description: 'Hố đen Đen–Đỏ huyền thoại độc quyền bậc LGM.', shardPrice: 2400, pointsPrice: null, previewMode: 'supernova3d', palette: P.lgm_singularity },
  { id: 'ac_lgm_celestial_prism', category: 'ac_effect', rarity: 'legendary_grandmaster', name: 'LGM Celestial Prism Nova', description: 'Siêu tân tinh cầu vồng kim cương 3D đa sắc đỉnh cao bậc LGM.', shardPrice: 2400, pointsPrice: null, previewMode: 'supernova3d', palette: P.celestial_prism },
  { id: 'ac_lgm_sakura_dragon', category: 'ac_effect', rarity: 'legendary_grandmaster', name: 'LGM Sakura Cyber Dragon', description: 'Lôi long anh đào vàng hồng–đỏ thẫm giáng sấm 3D huyền thoại.', shardPrice: 2400, pointsPrice: null, previewMode: 'cyberStrike3d', palette: P.sakura_dragon },
  { id: 'ac_lgm_event_horizon_crownfall', category: 'ac_effect', rarity: 'legendary_grandmaster', name: 'Chronostasis: Zero Hour', description: 'Một thành phố bị khóa giữa một nhịp đồng hồ; thời gian tua ngược rồi xé mở thành dấu AC huyền thoại.', shardPrice: 2400, pointsPrice: null, previewMode: 'warpPortal3d', palette: P.event_horizon_crownfall },
  { id: 'ac_anime_eclipse_sever', category: 'ac_effect', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Nhật Thực Trảm Không — Eclipse Sever', description: 'Nhật thực đỏ-hoàng kim ngưng đọng mưa rơi, bị nhát trảm kinh tuyến xẻ đôi thực tại rồi mở ra biển gương sao hiện chữ AC.', shardPrice: 0, pointsPrice: 0, previewMode: 'supernova3d', palette: P.eclipse_sever },
  { id: 'ac_anime_gojo_purple', category: 'ac_effect', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Hollow Purple: Unlimited', description: 'Bầu trời xoay tròn hội tụ Thương & Hách bùng nổ trắng xóa rồi mở ra biểu tượng AC.', shardPrice: 0, pointsPrice: 0, previewMode: 'supernova3d', palette: P.celestial_prism },
  { id: 'ac_anime_frieren_zoltraak', category: 'ac_effect', rarity: 'specialist', name: 'Zoltraak: Starlight Finale', description: 'Ma pháp trận lục giác đa tầng bùng tia Zoltraak trắng xóa rồi mở ra đêm sao AC.', shardPrice: 180, pointsPrice: 260, previewMode: 'cubeBurst3d', palette: P.cyan_crystal },
  { id: 'ac_anime_bluelock_egoist', category: 'ac_effect', rarity: 'expert', name: 'Egoist Overdrive', description: 'Sân vận động ánh sáng xanh hội tụ xung kích trắng xóa khai mở trạng thái AC.', shardPrice: 300, pointsPrice: 420, previewMode: 'cyberStrike3d', palette: P.sapphire_shield },
  { id: 'ac_anime_edgerunners_sandevistan', category: 'ac_effect', rarity: 'expert', name: 'Sandevistan: Afterimage', description: 'Phố đêm neon bứt tốc phân ảnh đa sắc chớp sáng mở khóa màn hình AC.', shardPrice: 300, pointsPrice: 420, previewMode: 'cyberStrike3d', palette: P.neon_synthwave },
  { id: 'ac_anime_sololeveling_arise', category: 'ac_effect', rarity: 'candidate_master', name: 'Shadow Monarch: ARISE', description: 'Thánh đường obsidian bùng ngọn lửa tím-lam xóa trắng không gian hiện chữ AC.', shardPrice: 520, pointsPrice: 700, previewMode: 'warpPortal3d', palette: P.violet_eclipse },
  { id: 'ac_anime_demonslayer_hinokami', category: 'ac_effect', rarity: 'master', name: 'Hinokami Kagura: Sun Halo', description: 'Đêm trăng cổng đền quấn rồng nước-lửa nét cọ mực ufotable chém sáng bừng chữ AC.', shardPrice: 900, pointsPrice: 1200, previewMode: 'supernova3d', palette: P.golden_phoenix },
  { id: 'ac_anime_sukuna_shrine', category: 'ac_effect', rarity: 'grandmaster', name: 'Malevolent Shrine: Dismantle', description: 'Đền thờ trăng đỏ với loạt nhát trảm Hắc Thiểm bùng lóa rồi lắng đọng hiện AC.', shardPrice: 1500, pointsPrice: 2000, previewMode: 'cyberStrike3d', palette: P.crimson_warp },
  { id: 'ac_anime_naruto_rasenshuriken', category: 'ac_effect', rarity: 'specialist', name: 'Rasenshuriken: Azure Gale', description: 'Thung lũng Tận Cùng dưới trăng khuyết, hai luồng phong độn lam ngọc hội tụ trắng xóa mở ra chữ AC.', shardPrice: 180, pointsPrice: 260, previewMode: 'supernova3d', palette: P.cyan_crystal },
  { id: 'ac_anime_aot_paths', category: 'ac_effect', rarity: 'candidate_master', name: 'Coordinate: Astral Paths', description: 'Sa mạc tinh vân với cột sáng Con Đường hoàng kim xoắn tụ trắng xóa rồi mở ra biểu tượng AC.', shardPrice: 520, pointsPrice: 700, previewMode: 'supernova3d', palette: P.solaris_gold },
  { id: 'ac_anime_onepiece_gear5', category: 'ac_effect', rarity: 'master', name: 'Sun God: Dawn Drums', description: 'Biển đêm mây trắng ánh trăng bình minh bùng tỏa nhịp trống tự do rồi lắng đọng hiện chữ AC.', shardPrice: 900, pointsPrice: 1200, previewMode: 'supernova3d', palette: P.coral_sunset },
  { id: 'ac_anime_bleach_tensa', category: 'ac_effect', rarity: 'grandmaster', name: 'Getsuga: Lunar Eclipse', description: 'Nhật thực đỏ bạc trên mặt gương đêm cùng nhát trảm Nguyệt Nha gọn sắc mở ra biểu tượng AC.', shardPrice: 1500, pointsPrice: 2000, previewMode: 'cyberStrike3d', palette: P.crimson_warp },
  { id: 'ac_anime_eva_horizon', category: 'ac_effect', rarity: 'legendary_grandmaster', name: 'Third Impact: Crimson Horizon', description: 'Biển gương đỏ thẫm chân trời vô tận cùng hai vệt sáng hoàng kim hòa tụ trắng xóa hiện AC.', shardPrice: 2400, pointsPrice: null, previewMode: 'supernova3d', palette: P.lgm_singularity },

  // ── 2. Avatar Frames 3D (20 items across 8 tiers) ──────────────────────────
  { id: 'frame_newbie', category: 'avatar_frame', rarity: 'newbie', name: 'Khung Newbie Slate', description: 'Viền bạc tối giản cho lập trình viên mới.', shardPrice: 50, pointsPrice: 80, palette: P.silver_spark },
  { id: 'frame_newbie_pastel_cloud', category: 'avatar_frame', rarity: 'newbie', name: 'Khung Pastel Cloud', description: 'Viền mây trời xanh–kem nhẹ nhàng phong cách Cozy.', shardPrice: 50, pointsPrice: 80, palette: P.pastel_cloud },

  { id: 'frame_pupil', category: 'avatar_frame', rarity: 'pupil', name: 'Khung Pupil Emerald', description: 'Viền lục bảo sáng khỏe khoắn.', shardPrice: 100, pointsPrice: 150, palette: P.emerald_leaf },
  { id: 'frame_pupil_sakura_mint', category: 'avatar_frame', rarity: 'pupil', name: 'Khung Sakura Mint', description: 'Viền bạc hà điểm xuyết sắc hồng hoa anh đào tươi sáng.', shardPrice: 100, pointsPrice: 150, palette: P.sakura_mint },

  { id: 'frame_specialist', category: 'avatar_frame', rarity: 'specialist', name: 'Khung Specialist Cyan', description: 'Khung ngọc lam có tia sáng chuyển động.', shardPrice: 180, pointsPrice: 260, palette: P.cyan_crystal },
  { id: 'frame_specialist_lavender_mist', category: 'avatar_frame', rarity: 'specialist', name: 'Khung Lavender Mist', description: 'Khung tím oải hương ánh bạc thanh lịch.', shardPrice: 180, pointsPrice: 260, palette: P.lavender_mist },

  { id: 'frame_expert', category: 'avatar_frame', rarity: 'expert', name: 'Khung Expert Royal Blue', description: 'Vòng ánh sáng xanh dương cao cấp.', shardPrice: 300, pointsPrice: 420, palette: P.sapphire_shield },
  { id: 'frame_expert_amber_forge', category: 'avatar_frame', rarity: 'expert', name: 'Khung Amber Forge', description: 'Viền hổ phách–đồng cổ rực lửa chiến binh.', shardPrice: 300, pointsPrice: 420, palette: P.amber_forge },

  { id: 'frame_cm', category: 'avatar_frame', rarity: 'candidate_master', name: 'Khung Candidate Master Violet', description: 'Khung tím neon xoay 3D nổi bật trên BXH.', shardPrice: 520, pointsPrice: 700, palette: P.violet_eclipse },
  { id: 'frame_cm_midnight_aurora', category: 'avatar_frame', rarity: 'candidate_master', name: 'Khung Midnight Aurora', description: 'Vòng cực quang ngọc lam–chàm xoay 3D huyền ảo.', shardPrice: 520, pointsPrice: 700, palette: P.midnight_aurora },
  { id: 'frame_cm_coral_sunset', category: 'avatar_frame', rarity: 'candidate_master', name: 'Khung Coral Sunset', description: 'Vòng hoàng hôn san hô–vàng hồng ấm áp sang trọng.', shardPrice: 520, pointsPrice: 700, palette: P.coral_sunset },

  { id: 'frame_master', category: 'avatar_frame', rarity: 'master', name: 'Khung Master Solar Gold', description: 'Vòng vàng cam kim loại ánh dương.', shardPrice: 900, pointsPrice: 1200, palette: P.golden_phoenix },
  { id: 'frame_master_emerald_lotus', category: 'avatar_frame', rarity: 'master', name: 'Khung Emerald Lotus', description: 'Vòng ngọc bích khảm vàng kim xoay 3D tinh xảo.', shardPrice: 900, pointsPrice: 1200, palette: P.emerald_lotus },
  { id: 'frame_master_neon_synthwave', category: 'avatar_frame', rarity: 'master', name: 'Khung Neon Synthwave', description: 'Vòng đôi hồng neon–cyan phát sáng đậm chất Esports.', shardPrice: 900, pointsPrice: 1200, palette: P.neon_synthwave },

  { id: 'frame_gm', category: 'avatar_frame', rarity: 'grandmaster', name: 'Khung Grandmaster Crimson', description: 'Hào quang đỏ rực của bậc Đại Kiện Tướng.', shardPrice: 1500, pointsPrice: 2000, palette: P.crimson_warp },
  { id: 'frame_gm_abyssal_frost', category: 'avatar_frame', rarity: 'grandmaster', name: 'Khung Abyssal Frost', description: 'Vòng quỹ đạo băng tinh–bạch kim sắc lạnh bậc GM.', shardPrice: 1500, pointsPrice: 2000, palette: P.abyssal_frost },
  { id: 'frame_gm_solaris_gold', category: 'avatar_frame', rarity: 'grandmaster', name: 'Khung Solaris Imperial Gold', description: 'Vòng hoàng kim–ngà voi tỏa nắng uy nghi bậc GM.', shardPrice: 1500, pointsPrice: 2000, palette: P.solaris_gold },

  { id: 'frame_lgm', category: 'avatar_frame', rarity: 'legendary_grandmaster', name: 'Khung LGM Black–Red Crown', description: 'Vương miện Đen–Đỏ xoay 3D biểu tượng Legendary Grandmaster.', shardPrice: 2400, pointsPrice: null, palette: P.lgm_singularity },
  { id: 'frame_lgm_celestial_prism', category: 'avatar_frame', rarity: 'legendary_grandmaster', name: 'Khung LGM Celestial Prism', description: 'Vương miện đa sắc cầu vồng kim cương xoay 3D tuyệt đỉnh.', shardPrice: 2400, pointsPrice: null, palette: P.celestial_prism },
  { id: 'frame_lgm_sakura_dragon', category: 'avatar_frame', rarity: 'legendary_grandmaster', name: 'Khung LGM Sakura Dragon', description: 'Vương miện anh đào vàng hồng–lôi long đỏ thẫm độc quyền LGM.', shardPrice: 2400, pointsPrice: null, palette: P.sakura_dragon },
  { id: 'frame_eclipse_sever', category: 'avatar_frame', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Khung Nhật Thực Trảm Không', description: 'Vòng nhật thực đỏ thẫm–hoàng kim xoay đối chiều bị đường kinh tuyến ánh sáng xẻ đôi quanh khung đại diện.', shardPrice: 0, pointsPrice: 0, palette: P.eclipse_sever },
  { id: 'frame_void_infinity', category: 'avatar_frame', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Khung Hư Không Vô Cực', description: 'Vòng hư không tử sắc–lam điện xoay 3D kèm biểu tượng Vô Cực lơ lửng đầy uy quyền.', shardPrice: 0, pointsPrice: 0, palette: P.void_infinity },
  { id: 'frame_jade_dragon', category: 'avatar_frame', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Khung Bạch Long Ngọc Bích', description: 'Vân mây ngọc bích khảm hoàng kim chạm khắc tinh xảo cùng minh châu tỏa sáng.', shardPrice: 0, pointsPrice: 0, palette: P.jade_dragon },
  { id: 'frame_solar_phoenix', category: 'avatar_frame', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Khung Phượng Hoàng Thánh Hỏa', description: 'Đôi cánh phượng hoàng lửa vàng rực rỡ ôm trọn khung đại diện kèm vương miện thái dương.', shardPrice: 0, pointsPrice: 0, palette: P.solar_phoenix },
  { id: 'frame_thunder_sovereign', category: 'avatar_frame', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Khung Lôi Thần Tinh Vực', description: 'Vòng sấm sét tử điện–lam quang sắc lạnh kèm lôi ấn xoay 3D quanh khung.', shardPrice: 0, pointsPrice: 0, palette: P.thunder_sovereign },
  { id: 'frame_glacial_seraph', category: 'avatar_frame', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Khung Thiên Nga Băng Tuyết', description: 'Đôi cánh pha lê băng tuyết 6 tầng ánh cực quang kèm vương miện kim cương tuyết.', shardPrice: 0, pointsPrice: 0, palette: P.glacial_seraph },
  { id: 'frame_blood_moon_rose', category: 'avatar_frame', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Khung Hoa Hồng Huyết Nguyệt', description: 'Họa tiết hoa hồng đỏ nhung quấn gai vàng cổ điển đầy khí chất hoàng tộc.', shardPrice: 0, pointsPrice: 0, palette: P.blood_moon_rose },

  // ── 3. Codeforces Nameplates (20 items across 8 tiers) ─────────────────────
  { id: 'name_newbie', category: 'nameplate', rarity: 'newbie', name: 'Tên Newbie Xám', description: 'Hiển thị tên phong cách Codeforces Newbie.', shardPrice: 50, pointsPrice: 80, palette: P.silver_spark },
  { id: 'name_newbie_pastel_cloud', category: 'nameplate', rarity: 'newbie', name: 'Tên Pastel Cloud', description: 'Tên chuyển sắc xanh trời dịu nhẹ phong cách Cozy.', shardPrice: 50, pointsPrice: 80, palette: P.pastel_cloud },

  { id: 'name_pupil', category: 'nameplate', rarity: 'pupil', name: 'Tên Pupil Xanh Lá', description: 'Hiển thị tên màu xanh lục Pupil chuẩn Codeforces.', shardPrice: 100, pointsPrice: 150, palette: P.emerald_leaf },
  { id: 'name_pupil_sakura_mint', category: 'nameplate', rarity: 'pupil', name: 'Tên Sakura Mint', description: 'Tên chuyển sắc bạc hà–anh đào tươi tắn nổi bật.', shardPrice: 100, pointsPrice: 150, palette: P.sakura_mint },

  { id: 'name_specialist', category: 'nameplate', rarity: 'specialist', name: 'Tên Specialist Ngọc Lam', description: 'Hiển thị tên màu Cyan Specialist sắc nét.', shardPrice: 180, pointsPrice: 260, palette: P.cyan_crystal },
  { id: 'name_specialist_lavender_mist', category: 'nameplate', rarity: 'specialist', name: 'Tên Lavender Mist', description: 'Tên sắc tím oải hương ánh bạc dịu mắt.', shardPrice: 180, pointsPrice: 260, palette: P.lavender_mist },

  { id: 'name_expert', category: 'nameplate', rarity: 'expert', name: 'Tên Expert Xanh Dương', description: 'Hiển thị tên màu xanh dương Expert nổi bật.', shardPrice: 300, pointsPrice: 420, palette: P.sapphire_shield },
  { id: 'name_expert_amber_forge', category: 'nameplate', rarity: 'expert', name: 'Tên Amber Forge', description: 'Tên ánh hổ phách–đồng cổ mạnh mẽ chuẩn cao thủ.', shardPrice: 300, pointsPrice: 420, palette: P.amber_forge },

  { id: 'name_cm', category: 'nameplate', rarity: 'candidate_master', name: 'Tên Candidate Master Tím', description: 'Tên màu tím quý tộc Candidate Master.', shardPrice: 520, pointsPrice: 700, palette: P.violet_eclipse },
  { id: 'name_cm_midnight_aurora', category: 'nameplate', rarity: 'candidate_master', name: 'Tên Midnight Aurora', description: 'Tên cực quang ngọc lam–chàm ánh kim sắc nét.', shardPrice: 520, pointsPrice: 700, palette: P.midnight_aurora },
  { id: 'name_cm_coral_sunset', category: 'nameplate', rarity: 'candidate_master', name: 'Tên Coral Sunset', description: 'Tên hoàng hôn san hô–vàng hồng lấp lánh.', shardPrice: 520, pointsPrice: 700, palette: P.coral_sunset },

  { id: 'name_master', category: 'nameplate', rarity: 'master', name: 'Tên Master Cam Vàng', description: 'Tên cam rực rỡ ánh kim Master.', shardPrice: 900, pointsPrice: 1200, palette: P.golden_phoenix },
  { id: 'name_master_emerald_lotus', category: 'nameplate', rarity: 'master', name: 'Tên Emerald Lotus', description: 'Tên ngọc bích dát vàng ánh kim sang trọng.', shardPrice: 900, pointsPrice: 1200, palette: P.emerald_lotus },
  { id: 'name_master_neon_synthwave', category: 'nameplate', rarity: 'master', name: 'Tên Neon Synthwave', description: 'Tên hồng neon–cyan phát sáng chuẩn Cyber Esports.', shardPrice: 900, pointsPrice: 1200, palette: P.neon_synthwave },

  { id: 'name_gm', category: 'nameplate', rarity: 'grandmaster', name: 'Tên Grandmaster Đỏ Rực', description: 'Tên đỏ rực đầy uy lực của Grandmaster.', shardPrice: 1500, pointsPrice: 2000, palette: P.crimson_warp },
  { id: 'name_gm_abyssal_frost', category: 'nameplate', rarity: 'grandmaster', name: 'Tên Abyssal Frost', description: 'Tên ánh băng xanh–bạch kim tỏa khí chất lạnh lùng bậc GM.', shardPrice: 1500, pointsPrice: 2000, palette: P.abyssal_frost },
  { id: 'name_gm_solaris_gold', category: 'nameplate', rarity: 'grandmaster', name: 'Tên Solaris Imperial Gold', description: 'Tên hoàng kim rực chói lướt ánh kim bậc GM.', shardPrice: 1500, pointsPrice: 2000, palette: P.solaris_gold },

  { id: 'name_lgm', category: 'nameplate', rarity: 'legendary_grandmaster', name: 'Tên LGM Đen–Đỏ Huyền Thoại', description: 'Chữ cái đầu ĐEN + phần còn lại ĐỎ — đặc trưng Legendary Grandmaster!', shardPrice: 2400, pointsPrice: null, palette: P.lgm_singularity },
  { id: 'name_lgm_celestial_prism', category: 'nameplate', rarity: 'legendary_grandmaster', name: 'Tên LGM Celestial Prism', description: 'Tên cầu vồng kim cương đa sắc chuyển động rực rỡ bậc LGM.', shardPrice: 2400, pointsPrice: null, palette: P.celestial_prism },
  { id: 'name_lgm_sakura_dragon', category: 'nameplate', rarity: 'legendary_grandmaster', name: 'Tên LGM Sakura Dragon', description: 'Tên vàng hồng–anh đào ánh lôi long huyền thoại bậc LGM.', shardPrice: 2400, pointsPrice: null, palette: P.sakura_dragon },
  { id: 'name_eclipse_sever', category: 'nameplate', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Biển Tên Trảm Không', description: 'Biển tên hắc diện–đỏ thẫm lướt tia sáng kinh tuyến hoàng kim sắc lạnh bậc LGM.', shardPrice: 0, pointsPrice: 0, palette: P.eclipse_sever },

  // ── 4. Profile Auras (20 items across 8 tiers) ─────────────────────────────
  { id: 'aura_newbie', category: 'profile_aura', rarity: 'newbie', name: 'Hào Quang Newbie Mist', description: 'Vầng sáng sương bạc nhẹ nhàng quanh hồ sơ.', shardPrice: 50, pointsPrice: 80, palette: P.silver_spark },
  { id: 'aura_newbie_pastel_cloud', category: 'profile_aura', rarity: 'newbie', name: 'Hào Quang Pastel Cloud', description: 'Làn mây xanh trời–kem êm dịu quanh thẻ hồ sơ.', shardPrice: 50, pointsPrice: 80, palette: P.pastel_cloud },

  { id: 'aura_pupil', category: 'profile_aura', rarity: 'pupil', name: 'Hào Quang Pupil Meadow', description: 'Sắc xanh mát dịu lan tỏa quanh thẻ học bạ.', shardPrice: 100, pointsPrice: 150, palette: P.emerald_leaf },
  { id: 'aura_pupil_sakura_mint', category: 'profile_aura', rarity: 'pupil', name: 'Hào Quang Sakura Mint', description: 'Ánh bạc hà điểm cánh hoa anh đào mềm mại.', shardPrice: 100, pointsPrice: 150, palette: P.sakura_mint },

  { id: 'aura_specialist', category: 'profile_aura', rarity: 'specialist', name: 'Hào Quang Specialist Prism', description: 'Tia lăng kính ngọc lam xoay nhẹ.', shardPrice: 180, pointsPrice: 260, palette: P.cyan_crystal },
  { id: 'aura_specialist_lavender_mist', category: 'profile_aura', rarity: 'specialist', name: 'Hào Quang Lavender Mist', description: 'Làn sương oải hương ánh bạc bao quanh hồ sơ.', shardPrice: 180, pointsPrice: 260, palette: P.lavender_mist },

  { id: 'aura_expert', category: 'profile_aura', rarity: 'expert', name: 'Hào Quang Expert Pulse', description: 'Nhịp sóng năng lượng xanh dương Expert.', shardPrice: 300, pointsPrice: 420, palette: P.sapphire_shield },
  { id: 'aura_expert_amber_forge', category: 'profile_aura', rarity: 'expert', name: 'Hào Quang Amber Forge', description: 'Nhiệt quang hổ phách–đồng cổ tỏa ấm thẻ cá nhân.', shardPrice: 300, pointsPrice: 420, palette: P.amber_forge },

  { id: 'aura_cm', category: 'profile_aura', rarity: 'candidate_master', name: 'Hào Quang CM Nebula', description: 'Tinh vân tím lấp lánh đẳng cấp CM.', shardPrice: 520, pointsPrice: 700, palette: P.violet_eclipse },
  { id: 'aura_cm_midnight_aurora', category: 'profile_aura', rarity: 'candidate_master', name: 'Hào Quang Midnight Aurora', description: 'Dải cực quang ngọc lam–chàm lướt nhẹ trên hồ sơ.', shardPrice: 520, pointsPrice: 700, palette: P.midnight_aurora },
  { id: 'aura_cm_coral_sunset', category: 'profile_aura', rarity: 'candidate_master', name: 'Hào Quang Coral Sunset', description: 'Vầng sáng hoàng hôn san hô–vàng hồng quyến rũ.', shardPrice: 520, pointsPrice: 700, palette: P.coral_sunset },

  { id: 'aura_master', category: 'profile_aura', rarity: 'master', name: 'Hào Quang Master Corona', description: 'Vầng nhật hoa vàng cam rực sáng.', shardPrice: 900, pointsPrice: 1200, palette: P.golden_phoenix },
  { id: 'aura_master_emerald_lotus', category: 'profile_aura', rarity: 'master', name: 'Hào Quang Emerald Lotus', description: 'Làn sáng sen ngọc bích ánh vàng quý phái.', shardPrice: 900, pointsPrice: 1200, palette: P.emerald_lotus },
  { id: 'aura_master_neon_synthwave', category: 'profile_aura', rarity: 'master', name: 'Hào Quang Neon Synthwave', description: 'Hào quang hồng neon–cyan phát sáng phong cách tương lai.', shardPrice: 900, pointsPrice: 1200, palette: P.neon_synthwave },

  { id: 'aura_gm', category: 'profile_aura', rarity: 'grandmaster', name: 'Hào Quang GM Inferno', description: 'Khí chất đỏ rực của cao thủ Grandmaster.', shardPrice: 1500, pointsPrice: 2000, palette: P.crimson_warp },
  { id: 'aura_gm_abyssal_frost', category: 'profile_aura', rarity: 'grandmaster', name: 'Hào Quang Abyssal Frost', description: 'Khí băng bạch kim–xanh băng tỏa sáng uy nghiêm bậc GM.', shardPrice: 1500, pointsPrice: 2000, palette: P.abyssal_frost },
  { id: 'aura_gm_solaris_gold', category: 'profile_aura', rarity: 'grandmaster', name: 'Hào Quang Solaris Gold', description: 'Ánh hào quang hoàng kim–ngà voi rực rỡ bậc GM.', shardPrice: 1500, pointsPrice: 2000, palette: P.solaris_gold },

  { id: 'aura_lgm', category: 'profile_aura', rarity: 'legendary_grandmaster', name: 'Hào Quang LGM Event Horizon', description: 'Vòng chân trời sự kiện Đen–Đỏ độc tôn LGM.', shardPrice: 2400, pointsPrice: null, palette: P.lgm_singularity },
  { id: 'aura_lgm_celestial_prism', category: 'profile_aura', rarity: 'legendary_grandmaster', name: 'Hào Quang LGM Celestial Prism', description: 'Vầng hào quang cầu vồng kim cương đa chiều độc tôn bậc LGM.', shardPrice: 2400, pointsPrice: null, palette: P.celestial_prism },
  { id: 'aura_lgm_sakura_dragon', category: 'profile_aura', rarity: 'legendary_grandmaster', name: 'Hào Quang LGM Sakura Dragon', description: 'Lôi quang anh đào vàng hồng–đỏ thẫm uy quyền bậc LGM.', shardPrice: 2400, pointsPrice: null, palette: P.sakura_dragon },
  { id: 'aura_eclipse_sever', category: 'profile_aura', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Hào Quang Nhật Thực', description: 'Vầng nhật hoa đỏ–hoàng kim tỏa sáng kèm tàn lửa nhật thực lơ lửng quanh thẻ hồ sơ.', shardPrice: 0, pointsPrice: 0, palette: P.eclipse_sever },

  // ── 5. Fullscreen Takeover VFX (9 items: 3 free starters + 6 Gacha/Shop) ───
  { id: 'tk_kawaii_rain', category: 'screen_takeover', rarity: 'newbie', isDefaultFree: true, name: 'Kawaii Sticker Rain', description: 'Mưa sticker mèo, sao cười và tim dễ thương rơi nảy phủ kín màn hình khi đạt AC.', shardPrice: 0, pointsPrice: 0, previewMode: 'takeover2d', palette: P.pastel_cloud },
  { id: 'tk_sakura_rainbow', category: 'screen_takeover', rarity: 'pupil', isDefaultFree: true, name: 'Sakura & Rainbow Cloud', description: 'Cánh hoa anh đào xoáy nhẹ cùng cầu vồng pastel và mây kawaii bồng bềnh.', shardPrice: 0, pointsPrice: 0, previewMode: 'takeover2d', palette: P.sakura_mint },
  { id: 'tk_meteor_nebula', category: 'screen_takeover', rarity: 'specialist', isDefaultFree: true, name: 'Meteor Shower & Nebula', description: 'Mưa sao băng đa sắc lướt qua nền tinh vân vũ trụ rực rỡ.', shardPrice: 0, pointsPrice: 0, previewMode: 'takeover2d', palette: P.cyan_crystal },
  { id: 'tk_pixel_parade', category: 'screen_takeover', rarity: 'specialist', name: 'Pixel Parade', description: 'Đoàn nhân vật pixel diễu hành cuối màn hình tung pháo tim và confetti.', shardPrice: 180, pointsPrice: 260, previewMode: 'takeover2d', palette: P.lavender_mist },
  { id: 'tk_constellation_laser', category: 'screen_takeover', rarity: 'expert', name: 'Constellation Laser', description: 'Chùm tia laser kết nối chòm sao bầu trời tạo chữ ACCEPTED rực sáng.', shardPrice: 300, pointsPrice: 420, previewMode: 'takeover2d', palette: P.sapphire_shield },
  { id: 'tk_golden_code_rain', category: 'screen_takeover', rarity: 'candidate_master', name: 'Golden Code Rain', description: 'Mưa ký tự mã nguồn hoàng kim AC · 100% · O(1) phủ kín không gian.', shardPrice: 520, pointsPrice: 700, previewMode: 'takeover2d', palette: P.coral_sunset },
  { id: 'tk_prism_shatter', category: 'screen_takeover', rarity: 'master', name: 'Prism Shatter', description: 'Sóng xung kích lăng kính pha lê ngũ sắc vỡ tung lấp lánh toàn màn hình.', shardPrice: 900, pointsPrice: 1200, previewMode: 'takeover2d', palette: P.neon_synthwave },
  { id: 'tk_arcane_lightning', category: 'screen_takeover', rarity: 'grandmaster', name: 'Arcane Lightning', description: 'Tia sét ma thuật chạy dọc 4 viền hội tụ thành huy hiệu phát sáng.', shardPrice: 1500, pointsPrice: 2000, previewMode: 'takeover2d', palette: P.crimson_warp },
  { id: 'tk_black_hole', category: 'screen_takeover', rarity: 'legendary_grandmaster', name: 'Black Hole Singularity', description: 'Hố đen xoáy hút sao băng rồi bùng nổ siêu tân tinh huyền thoại bậc LGM.', shardPrice: 2400, pointsPrice: null, previewMode: 'takeover2d', palette: P.lgm_singularity },
  { id: 'tk_eclipse_sever', category: 'screen_takeover', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Nhật Thực Trảm Không (Takeover)', description: 'Nhát trảm kinh tuyến đỏ–hoàng kim xẻ đôi vòng nhật thực đối chiều cùng mảnh gương không gian toàn màn hình.', shardPrice: 0, pointsPrice: 0, previewMode: 'takeover2d', palette: P.eclipse_sever },

  // ── 6. Viewport Borders (6 items: 2 free starters + 4 Gacha/Shop) ──────────
  { id: 'vb_cute_corners', category: 'viewport_border', rarity: 'newbie', isDefaultFree: true, name: 'Cute Corner Stickers', description: '4 góc sticker dễ thương nhảy cổ vũ mỗi khi chạy thử và nộp bài.', shardPrice: 0, pointsPrice: 0, palette: P.pastel_cloud },
  { id: 'vb_sakura_petals', category: 'viewport_border', rarity: 'pupil', isDefaultFree: true, name: 'Sakura Petals Edge', description: 'Viền hồng pastel mềm mại điểm cánh hoa anh đào ở 4 góc màn hình.', shardPrice: 0, pointsPrice: 0, palette: P.sakura_mint },
  { id: 'vb_frost_ice', category: 'viewport_border', rarity: 'specialist', name: 'Frost Ice Frame', description: 'Khung băng tinh pha lê ánh lam lấp lánh dọc 4 cạnh.', shardPrice: 180, pointsPrice: 260, palette: P.cyan_crystal },
  { id: 'vb_streak_aura', category: 'viewport_border', rarity: 'expert', name: 'Streak Combo Aura', description: 'Hào quang viền tự đổi sắc theo chuỗi AC liên tiếp x3 · x5 · x10+.', shardPrice: 300, pointsPrice: 420, palette: P.amber_forge },
  { id: 'vb_cyber_circuit', category: 'viewport_border', rarity: 'master', name: 'Cyber Neon Circuit', description: 'Mạch điện tử neon sắc nét nhịp xung quanh 4 cạnh phòng code.', shardPrice: 900, pointsPrice: 1200, palette: P.neon_synthwave },
  { id: 'vb_galaxy_nebula', category: 'viewport_border', rarity: 'grandmaster', name: 'Galaxy Nebula Edge', description: 'Dải cực quang tinh vân vũ trụ lướt nhẹ quanh khung màn hình.', shardPrice: 1500, pointsPrice: 2000, palette: P.abyssal_frost },
  { id: 'vb_eclipse_sever', category: 'viewport_border', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Viền Nhật Thực Trảm Không', description: 'Viền plasma nhật hoa đỏ–hoàng kim quanh 4 cạnh màn hình kèm 4 ấn kiếm tinh tú ở góc.', shardPrice: 0, pointsPrice: 0, palette: P.eclipse_sever },
  { id: 'vb_void_infinity', category: 'viewport_border', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Viền Hư Không Vô Cực', description: 'Khung viền tử sắc–lam điện năng lượng hư không kèm 4 ấn Vô Cực điêu khắc ở 4 góc.', shardPrice: 0, pointsPrice: 0, palette: P.void_infinity },
  { id: 'vb_jade_dragon', category: 'viewport_border', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Viền Bạch Long Ngọc Bích', description: 'Đường long mạch ngọc bích–hoàng kim chạy dọc 4 cạnh cùng họa tiết vân mây cổ điển.', shardPrice: 0, pointsPrice: 0, palette: P.jade_dragon },
  { id: 'vb_solar_phoenix', category: 'viewport_border', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Viền Phượng Hoàng Thánh Hỏa', description: 'Lông vũ phượng hoàng rực lửa vàng kim ôm 4 góc màn hình cùng dải ánh dương ấm áp.', shardPrice: 0, pointsPrice: 0, palette: P.solar_phoenix },
  { id: 'vb_thunder_sovereign', category: 'viewport_border', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Viền Lôi Thần Tinh Vực', description: 'Tia lôi điện tím–lam sắc bén bao quanh khung code kèm 4 lôi ấn phát sáng ở góc.', shardPrice: 0, pointsPrice: 0, palette: P.thunder_sovereign },
  { id: 'vb_glacial_seraph', category: 'viewport_border', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Viền Thiên Nga Băng Tuyết', description: 'Cánh pha lê băng tinh ánh kim cương cực quang chạm khắc tinh tế quanh 4 góc màn hình.', shardPrice: 0, pointsPrice: 0, palette: P.glacial_seraph },
  { id: 'vb_blood_moon_rose', category: 'viewport_border', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Viền Hoa Hồng Huyết Nguyệt', description: 'Viền huyết nguyệt đỏ nhung dát vàng cổ điển điểm 4 đóa hồng gai sang trọng ở 4 góc.', shardPrice: 0, pointsPrice: 0, palette: P.blood_moon_rose },

  // ── 7. Cursor Trails & Click Bursts (6 items: 2 free starters + 4 Gacha/Shop)
  { id: 'ct_stardust', category: 'cursor_trail', rarity: 'newbie', isDefaultFree: true, name: 'Stardust Trail', description: 'Vệt bụi sao lấp lánh nhẹ nhàng bám theo con trỏ chuột.', shardPrice: 0, pointsPrice: 0, palette: P.silver_spark },
  { id: 'ct_cat_paws', category: 'cursor_trail', rarity: 'pupil', isDefaultFree: true, name: 'Cat Paw Prints', description: 'Dấu chân mèo pastel dễ thương thoáng hiện theo từng cú rê chuột.', shardPrice: 0, pointsPrice: 0, palette: P.sakura_mint },
  { id: 'ct_pastel_rainbow', category: 'cursor_trail', rarity: 'specialist', name: 'Pastel Rainbow Ribbon', description: 'Dải lụa cầu vồng pastel mượt mà lướt theo con trỏ.', shardPrice: 180, pointsPrice: 260, palette: P.lavender_mist },
  { id: 'ct_sakura_blossom', category: 'cursor_trail', rarity: 'expert', name: 'Sakura Blossom Trail', description: 'Cánh hoa anh đào hồng nhẹ bay theo chuyển động chuột.', shardPrice: 300, pointsPrice: 420, palette: P.sapphire_shield },
  { id: 'ct_cyber_plasma', category: 'cursor_trail', rarity: 'master', name: 'Plasma Arc Trail', description: 'Tia plasma hồng–cyan rực sáng chuẩn Cyber Esports.', shardPrice: 900, pointsPrice: 1200, palette: P.neon_synthwave },
  { id: 'ct_celestial_comet', category: 'cursor_trail', rarity: 'grandmaster', name: 'Celestial Comet', description: 'Đuôi sao chổi hoàng kim tỏa bụi tinh tú đẳng cấp GM.', shardPrice: 1500, pointsPrice: 2000, palette: P.solaris_gold },
  { id: 'ct_eclipse_sever', category: 'cursor_trail', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Kiếm Khí Nhật Thực', description: 'Dải kiếm khí đỏ–hoàng kim sắc lẹm kéo theo tia trăng khuyết và tàn mực theo từng nhịp chuột.', shardPrice: 0, pointsPrice: 0, palette: P.eclipse_sever },
];

export const DEFAULT_FREE_ITEM_IDS: ReadonlyArray<string> = COSMETIC_ITEMS
  .filter((item) => item.isDefaultFree)
  .map((item) => item.id);

const DEFAULT_FREE_ITEM_SET = new Set<string>(DEFAULT_FREE_ITEM_IDS);

export function isDefaultFreeItem(itemId?: string | null): boolean {
  if (!itemId) return false;
  return DEFAULT_FREE_ITEM_SET.has(itemId);
}

export const COSMETIC_ITEM_BY_ID: Record<string, CosmeticItem> = COSMETIC_ITEMS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, CosmeticItem>
);

export const AVATAR_PRESETS: ReadonlyArray<AvatarPresetMeta> = [
  { id: 'preset:coder_cat', label: 'Mèo Coder', bg: '#fce0e8', accent: '#b4436c' },
  { id: 'preset:coder_fox', label: 'Cáo Thuật Toán', bg: '#ffedd5', accent: '#ea580c' },
  { id: 'preset:coder_owl', label: 'Cú Đêm C++', bg: '#e0e7ff', accent: '#4338ca' },
  { id: 'preset:coder_panda', label: 'Gấu Trúc AC', bg: '#e2f8ec', accent: '#15803d' },
  { id: 'preset:coder_shiba', label: 'Shiba Tốc Độ', bg: '#fef3c7', accent: '#b45309' },
  { id: 'preset:coder_bunny', label: 'Thỏ Pastel', bg: '#f3e8ff', accent: '#7e22ce' },
  { id: 'preset:pixel_bot', label: 'Robot Pixel', bg: '#cffafe', accent: '#0e7490' },
  { id: 'preset:astro_kid', label: 'Phi Hành Gia', bg: '#dbeafe', accent: '#1d4ed8' },
  { id: 'preset:matcha_mochi', label: 'Mochi Matcha', bg: '#dcfce7', accent: '#166534' },
  { id: 'preset:berry_bear', label: 'Gấu Dâu Tây', bg: '#ffe4e6', accent: '#be123c' },
  { id: 'preset:cyber_knight', label: 'Hiệp Sĩ Cyber', bg: '#1e1b4b', accent: '#38bdf8' },
  { id: 'preset:lgm_crown', label: 'Vương Miện LGM', bg: '#18181b', accent: '#ef4444' },
];

export function resolveCosmeticRarityById(itemId?: string | null): CodeforcesRarity | null {
  if (!itemId) return null;
  return COSMETIC_ITEM_BY_ID[itemId]?.rarity || null;
}

export function getCosmeticPalette(itemId?: string | null): CosmeticPalette | null {
  if (!itemId) return null;
  return COSMETIC_ITEM_BY_ID[itemId]?.palette || null;
}

export function getCosmeticStyle(itemId?: string | null): CosmeticPaletteStyle | null {
  if (!itemId) return null;
  return COSMETIC_ITEM_BY_ID[itemId]?.palette.style || null;
}

export function getRarityTierRank(rarity?: CodeforcesRarity | null): number {
  if (!rarity) return 0;
  return RARITY_BY_ID[rarity]?.rankOrder || 0;
}

export function normalizeEquippedCosmetics(raw: unknown): EquippedCosmetics {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_EQUIPPED_COSMETICS };
  const obj = raw as Record<string, unknown>;
  return {
    ac_effect: typeof obj.ac_effect === 'string' ? obj.ac_effect : null,
    avatar_frame: typeof obj.avatar_frame === 'string' ? obj.avatar_frame : null,
    nameplate: typeof obj.nameplate === 'string' ? obj.nameplate : null,
    profile_aura: typeof obj.profile_aura === 'string' ? obj.profile_aura : null,
    screen_takeover: typeof obj.screen_takeover === 'string' ? obj.screen_takeover : null,
    viewport_border: typeof obj.viewport_border === 'string' ? obj.viewport_border : null,
    cursor_trail: typeof obj.cursor_trail === 'string' ? obj.cursor_trail : null,
  };
}
